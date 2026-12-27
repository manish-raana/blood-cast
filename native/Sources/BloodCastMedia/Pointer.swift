import AppKit
import ApplicationServices
import CBloodCast

/// The pointer as macOS draws it right now.
struct CursorImage { let buffer: CVPixelBuffer, size: CGSize, hot: CGPoint; fileprivate let mark: Int }

/// Where the pointer is and what was pressed, asked for once per frame.
///
/// This uses counters that macOS keeps for every session: how many clicks, scrolls and key presses
/// there have been. They need no permission and can't say which key it was.
final class Pointer {
    /// Whether one of BloodCast's own windows is being worked in. Set from the main thread.
    static let ours = Locked(false)

    private var presses: UInt32 = 0, scrolls: UInt32 = 0, keys: UInt32 = 0, ready = false
    private var script: (x: Double, y: Double, down: Bool)?, scripted: Int32 = 0
    private var frame = CGRect.zero, looked = 0.0
    let caret = Caret()

    private func count(_ t: CGEventType) -> UInt32 { CGEventSource.counterForEventType(.combinedSessionState, eventType: t) }

    /// Where the source is on the desktop, in points from the top left.
    func area(_ kind: Int32, _ id: UInt64, _ display: CGDirectDisplayID) -> CGRect {
        if kind != 2 { return CGDisplayBounds(kind == 1 ? CGDirectDisplayID(id) : display) }
        // A window can be moved without a new picture of it, so ask for its place a few times a second.
        let now = hostNow()
        if now - looked > 0.1 {
            looked = now
            var n = UnsafeRawPointer(bitPattern: UInt(id))
            let list = CGWindowListCreateDescriptionFromArray(CFArrayCreate(nil, &n, 1, nil)) as? [[CFString: Any]]
            if let d = list?.first?[kCGWindowBounds] as? NSDictionary, let r = CGRect(dictionaryRepresentation: d) { frame = r }
        }
        return frame
    }

    /// Whether a click at `p` landed on the shared thing, and not on something in front of it.
    private func counts(_ p: CGPoint, _ kind: Int32, _ id: UInt64) -> Bool {
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[CFString: Any]] ?? []
        for w in list {
            let pid = w[kCGWindowOwnerPID] as? Int32 ?? 0, layer = w[kCGWindowLayer] as? Int ?? 0
            guard let d = w[kCGWindowBounds] as? NSDictionary, let r = CGRect(dictionaryRepresentation: d), r.contains(p) else { continue }
            if pid == getpid() { return false }
            // The menu bar, the Dock and menus: part of a shared display, never part of a window.
            if layer != 0 { if kind == 1 { continue }; if layer < 0 { return false }; if kind == 3, pid == Int32(id) { return true }; continue }
            return kind == 1 || (kind == 2 && (w[kCGWindowNumber] as? UInt64) == id) || (kind == 3 && pid == Int32(id))
        }
        return kind == 1
    }

    /// Fills in everything but the time. `area` is where the source is on the desktop.
    func read(_ i: inout motion_Input, kind: Int32, id: UInt64, area: CGRect, wantsCaret: Bool) {
        if let s = script {
            i.x = s.x; i.y = s.y; i.press_x = s.x; i.press_y = s.y; i.presses = scripted; i.down = s.down ? 1 : 0
            scripted = 0
            return
        }
        let p = count(.leftMouseDown), s = count(.scrollWheel), k = count(.keyDown)
        defer { presses = p; scrolls = s; keys = k; ready = true }
        guard area.width > 1, area.height > 1, let at = CGEvent(source: nil)?.location else { return }
        i.x = (at.x - area.minX) / area.width; i.y = (at.y - area.minY) / area.height
        guard ready else { return }
        let mine = Pointer.ours.now
        if p != presses, counts(at, kind, id) { i.presses = Int32(clamping: p &- presses); i.press_x = i.x; i.press_y = i.y }
        i.down = !mine && CGEventSource.buttonState(.combinedSessionState, button: .left) ? 1 : 0
        i.scrolls = Int32(clamping: s &- scrolls)
        i.keys = mine ? 0 : Int32(clamping: k &- keys)
        guard wantsCaret else { return }
        if i.keys > 0 { caret.look() }
        if let c = caret.place { i.caret_x = (c.x - area.minX) / area.width; i.caret_y = (c.y - area.minY) / area.height; i.has_caret = 1 }
    }

    /// A pretend pointer in source coordinates, for automated tests. The real one is ignored from then on.
    func pretend(_ x: Double, _ y: Double, down: Bool) { if down, script?.down != true { scripted += 1 }; script = (x, y, down) }
}

/// Where the text cursor is in the front app, through macOS's accessibility interface.
///
/// It asks for the position of the selection and for its rectangle on screen, and for nothing else:
/// no text is ever read. Apps that don't tell are simply left alone.
final class Caret: @unchecked Sendable {
    private let queue = DispatchQueue(label: "bloodcast.caret", qos: .userInitiated)
    private let state = Locked<(at: CGPoint?, when: Double, busy: Bool)>((nil, 0, false))

    /// The caret, unless what is known about it is old.
    var place: CGPoint? { state.with { hostNow() - $0.when < 1.5 ? $0.at : nil } }

    func look() {
        guard AXIsProcessTrusted(), state.with({ s in if s.busy { return false }; s.busy = true; return true }) else { return }
        // Let the app put the character in first.
        queue.asyncAfter(deadline: .now() + 0.03) {
            let at = Caret.find()
            self.state.with { $0 = (at, hostNow(), false) }
        }
    }

    private static func find() -> CGPoint? {
        func get(_ e: AXUIElement, _ name: String) -> CFTypeRef? { var v: CFTypeRef?; return AXUIElementCopyAttributeValue(e, name as CFString, &v) == .success ? v : nil }
        let all = AXUIElementCreateSystemWide()
        AXUIElementSetMessagingTimeout(all, 0.1)
        guard let f = get(all, kAXFocusedUIElementAttribute), CFGetTypeID(f) == AXUIElementGetTypeID() else { return nil }
        let e = f as! AXUIElement
        AXUIElementSetMessagingTimeout(e, 0.1)
        // A password field gives nothing away, not even where its caret is.
        if let r = get(e, kAXSubroleAttribute) as? String, r == kAXSecureTextFieldSubrole { return nil }
        guard let range = get(e, kAXSelectedTextRangeAttribute) else { return nil }
        var v: CFTypeRef?
        guard AXUIElementCopyParameterizedAttributeValue(e, kAXBoundsForRangeParameterizedAttribute as CFString, range, &v) == .success, let v, CFGetTypeID(v) == AXValueGetTypeID() else { return nil }
        var r = CGRect.zero
        guard AXValueGetValue(v as! AXValue, .cgRect, &r), r.height > 1, r.height < 400 else { return nil }
        return CGPoint(x: r.midX, y: r.midY)
    }
}

/// Keeps a copy of the pointer's current shape while BloodCast draws it itself.
final class CursorWatch: @unchecked Sendable {
    private let state = Locked<CursorImage?>(nil)
    private var timer: DispatchSourceTimer?   // main thread only
    var onChange: (() -> Void)?
    var now: CursorImage? { state.now }

    func set(_ on: Bool) {
        DispatchQueue.main.async { [self] in
            if !on { self.timer?.cancel(); self.timer = nil; self.state.with { $0 = nil }; return }
            guard self.timer == nil else { return }
            let t = DispatchSource.makeTimerSource(queue: .main)
            t.schedule(deadline: .now(), repeating: 0.06, leeway: .milliseconds(10))
            t.setEventHandler { [weak self] in self?.look() }
            t.resume()
            self.timer = t
        }
    }

    private func look() {
        guard let c = NSCursor.currentSystem else { return }
        let reps = c.image.representations.compactMap { $0 as? NSBitmapImageRep }.sorted { $0.pixelsWide < $1.pixelsWide }
        guard let first = reps.first else { return }
        var h = Hasher()
        h.combine(c.hotSpot.x); h.combine(c.hotSpot.y); h.combine(first.pixelsWide); h.combine(first.pixelsHigh)
        if let p = first.bitmapData { h.combine(bytes: UnsafeRawBufferPointer(start: p, count: first.bytesPerPlane)) }
        let mark = h.finalize()
        guard state.now?.mark != mark else { return }
        // Four pixels for a point stay sharp when it is enlarged and zoomed in on.
        let rep = reps.first { $0.pixelsWide >= Int(c.image.size.width * 4) } ?? reps.last!
        guard let image = rep.cgImage, let b = drawn(rep.pixelsWide, rep.pixelsHigh, { $0.draw(image, in: CGRect(x: 0, y: 0, width: rep.pixelsWide, height: rep.pixelsHigh)) }) else { return }
        state.with { $0 = CursorImage(buffer: b, size: c.image.size, hot: c.hotSpot, mark: mark) }
        onChange?()
    }
}
