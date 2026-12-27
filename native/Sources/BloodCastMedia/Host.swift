import AppKit
import AVFoundation
import CBloodCast
import ObjectiveC

/// Cameras and microphones, kept up to date as they come and go.
final class Devices: @unchecked Sendable {
    static let shared = Devices()
    struct Item: Encodable { let id: String, name: String, video: Bool }
    private let state = Locked<(items: [Item], rev: UInt32)>(([], 0))
    var rev: UInt32 { state.now.rev }
    var json: Data { (try? JSONEncoder().encode(state.now.items)) ?? Data("[]".utf8) }
    private var watchers: [NSObjectProtocol] = []

    private init() {
        for n in [AVCaptureDevice.wasConnectedNotification, AVCaptureDevice.wasDisconnectedNotification] {
            watchers.append(NotificationCenter.default.addObserver(forName: n, object: nil, queue: nil) { [weak self] _ in self?.reload() })
        }
        reload()
    }
    private func reload() {
        DispatchQueue.global(qos: .userInitiated).async {
            func list(_ types: [AVCaptureDevice.DeviceType], _ kind: AVMediaType) -> [Item] {
                let best = AVCaptureDevice.default(for: kind)?.uniqueID
                let all = AVCaptureDevice.DiscoverySession(deviceTypes: types, mediaType: kind, position: .unspecified).devices
                return (all.filter { $0.uniqueID == best } + all.filter { $0.uniqueID != best }).map { Item(id: $0.uniqueID, name: $0.localizedName, video: kind == .video) }
            }
            let made = TestCamera.isOn ? [Item(id: TestCamera.id, name: "Test Camera", video: true)] : []
            let items = made + list([.builtInWideAngleCamera, .external, .continuityCamera], .video) + list([.microphone], .audio)
            self.state.with { $0 = (items, $0.rev + 1) }
            Wake.shared.poke()
        }
    }
}

/// The menu bar item. It only reports what was chosen; Blood carries it out.
@MainActor final class MenuBar: NSObject {
    static let shared = MenuBar()
    private var item: NSStatusItem?
        nonisolated static let actions = Locked<[Int32]>([])
    struct Look: Equatable { var live = false, canStart = false, mic = false, hasMic = false, camera = false, hasCamera = false, hidden = false, recording = false, locked = false, status = "" }
    private var look: Look?

    func update(_ l: Look) {
        guard l != look else { return }
        let menuChanged = look.map { a in var b = a; b.status = l.status; return b != l } ?? true
        look = l
        let i = item ?? NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        item = i
        if let b = i.button {
            let name = l.live ? (l.hidden ? "eye.slash.fill" : "record.circle.fill") : "drop.fill"
            let img = NSImage(systemSymbolName: name, accessibilityDescription: l.live ? "BloodCast, live" : "BloodCast")
            img?.isTemplate = true
            b.image = img
            b.imagePosition = .imageLeading
            b.font = .monospacedDigitSystemFont(ofSize: NSFont.systemFontSize, weight: .regular)
            b.title = l.status.isEmpty ? "" : " " + l.status
        }
        guard menuChanged else { return }
        let m = NSMenu()
        m.autoenablesItems = false
        func add(_ title: String, _ action: Int32, _ on: Bool = true, _ tick: Bool = false) {
            let x = NSMenuItem(title: title, action: #selector(chosen(_:)), keyEquivalent: "")
            x.target = self; x.tag = Int(action); x.isEnabled = on; x.state = tick ? .on : .off
            m.addItem(x)
        }
        if l.live { add("Stop Streaming", 2) } else { add("Start Streaming", 1, l.canStart) }
        m.addItem(.separator())
        add("Microphone", 3, l.hasMic, l.mic)
        add("Camera", 4, l.hasCamera, l.camera)
        add("Privacy Mode", 5, true, l.hidden)
        m.addItem(.separator())
        add(l.recording ? "Stop Recording" : "Start Recording", 8, l.recording || l.canStart || l.live)
        if l.recording { add("Add Marker", 10) }
        add("Hold This View", 9, true, l.locked)
        m.addItem(.separator())
        add("Open BloodCast", 6)
        add("Quit BloodCast", 7)
        i.menu = m
    }
    @objc private func chosen(_ i: NSMenuItem) { MenuBar.push(Int32(i.tag)) }
    nonisolated static func push(_ a: Int32) { actions.with { $0.append(a) }; Wake.shared.poke() }
}

/// Lets part of the title bar pass clicks to Blood's own controls under it. The window host draws
/// under the title bar but leaves AppKit's view on top, which would otherwise swallow them.
@MainActor enum TitleBar {
    static var range: ClosedRange<Double> = 0...0
    private static var done = false
    static func open(_ x0: Double, _ x1: Double) {
        range = min(x0, x1)...max(x0, x1)
        guard !done else { return }
        for w in NSApplication.shared.windows where w.isVisible && w.styleMask.contains(.fullSizeContentView) {
            guard let bar = w.standardWindowButton(.closeButton)?.superview?.superview, let base = object_getClass(bar),
                  let made = objc_allocateClassPair(base, "BloodCastTitleBar", 0) else { continue }
            let sel = #selector(NSView.hitTest(_:))
            typealias Hit = @convention(c) (NSView, Selector, NSPoint) -> NSView?
            let before = unsafeBitCast(class_getMethodImplementation(base, sel), to: Hit.self)
            let block: @convention(block) (NSView, NSPoint) -> NSView? = { v, p in
                let x = Double(v.superview?.convert(p, to: nil).x ?? p.x)
                return TitleBar.range.contains(x) ? nil : before(v, sel, p)
            }
            class_addMethod(made, sel, imp_implementationWithBlock(block), method_getTypeEncoding(class_getInstanceMethod(NSView.self, sel)!))
            objc_registerClassPair(made)
            object_setClass(bar, made)
            // Without this a press on a control still counts as dragging the window.
            var v = w.contentView.flatMap { $0.hitTest(NSPoint(x: $0.frame.midX, y: $0.frame.midY)) }
            while let view = v {
                if NSStringFromClass(type(of: view)) == "UiMetalView" {
                    let no: @convention(block) (NSView) -> Bool = { _ in false }
                    class_addMethod(type(of: view), #selector(getter: NSView.mouseDownCanMoveWindow), imp_implementationWithBlock(no), "c@:")
                }
                v = view.superview
            }
            done = true
            // Clicking the Dock icon brings a hidden window back.
            NotificationCenter.default.addObserver(forName: NSApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in MenuBar.push(6) }
            return
        }
    }
}

enum Access {
    static func state(_ what: Int32) -> Int32 {
        if what == 1 { return CGPreflightScreenCaptureAccess() ? 1 : 0 }
        if what == 2, TestCamera.isOn { return 1 }
        if what == 4 { return Shortcuts.isAllowed ? 1 : 0 }
        if what == 5 { return AXIsProcessTrusted() ? 1 : 0 }
        switch AVCaptureDevice.authorizationStatus(for: what == 2 ? .video : .audio) {
        case .authorized: return 1
        case .notDetermined: return 0
        default: return 2
        }
    }
    static func ask(_ what: Int32) {
        if what == 1 { DispatchQueue.global().async { _ = CGRequestScreenCaptureAccess(); Wake.shared.poke() }; return }
        if what == 4 { DispatchQueue.global().async { _ = CGRequestListenEventAccess(); Wake.shared.poke() }; return }
        if what == 5 { _ = AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue(): true] as CFDictionary); return }
        AVCaptureDevice.requestAccess(for: what == 2 ? .video : .audio) { _ in Wake.shared.poke() }
    }
    static func settings(_ what: Int32) {
        let pane = [1: "Privacy_ScreenCapture", 2: "Privacy_Camera", 4: "Privacy_ListenEvent", 5: "Privacy_Accessibility"][what] ?? "Privacy_Microphone"
        if let u = URL(string: "x-apple.systempreferences:com.apple.preference.security?\(pane)") { NSWorkspace.shared.open(u) }
    }
}
