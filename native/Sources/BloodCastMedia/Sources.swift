import AppKit
import CBloodCast
import ScreenCaptureKit

/// The displays, windows and apps that can be shared, with a small picture of each.
final class Sources: @unchecked Sendable {
    static let shared = Sources()
    struct Item: Encodable { let kind: Int, id: UInt64, title: String, app: String, w: Int, h: Int, slot: UInt32, bundle: String, away: Bool }

    private struct State { var items: [Item] = [], rev: UInt32 = 0, run = 0, ready: [(UInt32, CVPixelBuffer)] = [], lent: [CVPixelBuffer] = [] }
    private let state = Locked(State())
    var rev: UInt32 { state.now.rev }
    var json: Data { (try? JSONEncoder().encode(state.now.items)) ?? Data("[]".utf8) }

    /// Slot 1 is the live preview; each kind keeps its own range of the renderer's 64 slots.
    private let displaySlots: UInt32 = 2, windowSlots: UInt32 = 10, appSlots: UInt32 = 40
    private let hidden: Set<String> = ["com.apple.dock", "com.apple.WindowManager", "com.apple.controlcenter", "com.apple.notificationcenterui", "com.apple.Spotlight", "com.apple.wallpaper.agent", "com.apple.systemuiserver"]

    func refresh() {
        let run = state.with { s in s.run += 1; return s.run }
        Task { await load(run) }
    }

    private func load(_ run: Int) async {
        guard CGPreflightScreenCaptureAccess() else { return publish([], run) }
        var list: SCShareableContent?
        for wait in [0.2, 0.6, 1.2] {
            list = try? await shareable(false)
            if list != nil { break }
            try? await Task.sleep(for: .seconds(wait))
        }
        guard let content = list else { return publish([], run) }
        let me = getpid()
        var items: [Item] = [], shots: [(UInt32, SCContentFilter)] = [], icons: [(UInt32, pid_t)] = []
        let names = await MainActor.run { Dictionary(NSScreen.screens.compactMap { s in (s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? UInt32).map { ($0, s.localizedName) } }, uniquingKeysWith: { a, _ in a }) }
        let mine = content.applications.filter { $0.processID == me }
        for (i, d) in content.displays.prefix(8).enumerated() {
            let slot = displaySlots + UInt32(i)
            let filter = SCContentFilter(display: d, excludingApplications: mine, exceptingWindows: [])
            let scale = Double(filter.pointPixelScale)
            items.append(Item(kind: 1, id: UInt64(d.displayID), title: names[d.displayID] ?? "Display \(i + 1)", app: "", w: Int(Double(d.width) * scale), h: Int(Double(d.height) * scale), slot: slot, bundle: "", away: false))
            shots.append((slot, filter))
        }
        // The apps with an icon in the Dock. Only their windows are looked for on other desktops.
        let regular = await MainActor.run { Set(NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }.map(\.processIdentifier)) }
        let fit = content.windows.filter { w in
            guard let app = w.owningApplication, app.processID != me, !hidden.contains(app.bundleIdentifier), !app.applicationName.isEmpty else { return false }
            guard w.windowLayer == 0, w.frame.width >= 160, w.frame.height >= 100 else { return false }
            // Apps keep empty windows around that never show. Those have no title.
            return w.isOnScreen || (regular.contains(app.processID) && !(w.title ?? "").isEmpty)
        }
        // This desktop first, then full screen apps, other desktops and minimised windows.
        let windows = fit.filter(\.isOnScreen) + fit.filter { !$0.isOnScreen }
        for (i, w) in windows.prefix(30).enumerated() {
            let slot = windowSlots + UInt32(i)
            let app = w.owningApplication?.applicationName ?? ""
            let title = (w.title ?? "").isEmpty ? app : w.title!
            items.append(Item(kind: 2, id: UInt64(w.windowID), title: title, app: app, w: Int(w.frame.width), h: Int(w.frame.height), slot: slot, bundle: w.owningApplication?.bundleIdentifier ?? "", away: !w.isOnScreen))
            shots.append((slot, SCContentFilter(desktopIndependentWindow: w)))
        }
        let others = content.applications.filter { regular.contains($0.processID) && $0.processID != me && !$0.applicationName.isEmpty }
            .sorted { $0.applicationName.localizedCaseInsensitiveCompare($1.applicationName) == .orderedAscending }
        var seen = Set<pid_t>()
        for app in windows.filter(\.isOnScreen).compactMap(\.owningApplication) + others {
            guard seen.count < 24, seen.insert(app.processID).inserted else { continue }
            let slot = appSlots + UInt32(seen.count - 1)
            let n = windows.filter { $0.owningApplication?.processID == app.processID }.count
            items.append(Item(kind: 3, id: UInt64(app.processID), title: app.applicationName, app: "", w: n, h: 0, slot: slot, bundle: app.bundleIdentifier, away: !windows.contains { $0.isOnScreen && $0.owningApplication?.processID == app.processID }))
            icons.append((slot, app.processID))
        }
        publish(items, run)
        for (slot, pid) in icons { if let b = await MainActor.run(body: { iconBuffer(pid).map(Carry.init) }) { add(slot, b.value, run) } }
        for (slot, filter) in shots {
            guard state.now.run == run else { return }
            let c = SCStreamConfiguration()
            let (w, h) = fitted(Double(filter.contentRect.width), Double(filter.contentRect.height), in: 360, 224)
            c.width = w; c.height = h; c.showsCursor = false; c.pixelFormat = kCVPixelFormatType_32BGRA
            if let s = try? await SCScreenshotManager.captureSampleBuffer(contentFilter: filter, configuration: c), let b = s.imageBuffer { add(slot, b, run) }
        }
    }

    private func publish(_ items: [Item], _ run: Int) {
        state.with { s in guard s.run == run else { return }; s.items = items; s.ready = []; s.rev += 1 }
        Wake.shared.poke()
    }
    private func add(_ slot: UInt32, _ b: CVPixelBuffer, _ run: Int) {
        state.with { s in if s.run == run { s.ready.append((slot, b)) } }
        Wake.shared.poke()
    }
    /// The renderer reads a lent buffer until its slot is bound again, so the last few stay alive here.
    func takeThumb() -> (UInt32, CVPixelBuffer)? {
        state.with { s in
            guard !s.ready.isEmpty else { return nil }
            let r = s.ready.removeFirst()
            s.lent.append(r.1)
            if s.lent.count > 64 { s.lent.removeFirst() }
            return r
        }
    }
}

@MainActor private func iconBuffer(_ pid: pid_t) -> CVPixelBuffer? {
    guard let icon = NSRunningApplication(processIdentifier: pid)?.icon else { return nil }
    return drawn(96, 96) { ctx in
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
        icon.draw(in: NSRect(x: 0, y: 0, width: 96, height: 96))
        NSGraphicsContext.restoreGraphicsState()
    }
}

/// A Metal-ready BGRA buffer drawn with Core Graphics.
func drawn(_ w: Int, _ h: Int, _ body: (CGContext) -> Void) -> CVPixelBuffer? {
    var out: CVPixelBuffer?
    let attrs = [kCVPixelBufferIOSurfacePropertiesKey: [:], kCVPixelBufferMetalCompatibilityKey: true] as CFDictionary
    guard CVPixelBufferCreate(nil, w, h, kCVPixelFormatType_32BGRA, attrs, &out) == kCVReturnSuccess, let b = out else { return nil }
    CVPixelBufferLockBaseAddress(b, [])
    defer { CVPixelBufferUnlockBaseAddress(b, []) }
    guard let ctx = CGContext(data: CVPixelBufferGetBaseAddress(b), width: w, height: h, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b),
                              space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) else { return nil }
    ctx.clear(CGRect(x: 0, y: 0, width: w, height: h))
    body(ctx)
    return b
}
