import AppKit
import Carbon
import CBloodCast

/// Shows shortcuts such as Command-C. macOS asks the person for Input Monitoring first.
///
/// Every key press passes through `pressed`. One without Command or Control, other than Escape, is
/// dropped in its first lines, before its letter is even looked up. Whether the rest may be shown is
/// decided by `motion/shortcut.blood`. Nothing is kept but the picture of the last shortcut shown.
final class Shortcuts: @unchecked Sendable {
    /// The newest shortcut's picture, and a number that goes up with each one.
    private let shown = Locked<(picture: CVPixelBuffer?, count: Int, text: String)>((nil, 0, ""))
    var now: (picture: CVPixelBuffer?, count: Int, text: String) { shown.now }
    private let loop = Locked<(run: CFRunLoop, tap: CFMachPort)?>(nil)

    static var isAllowed: Bool { CGPreflightListenEventAccess() }

    /// Off removes the listener altogether, so nothing passes through it.
    func set(_ on: Bool) {
        if !on || !Shortcuts.isAllowed {
            let l = loop.with { l in let o = l; l = nil; return o }
            if let l { CGEvent.tapEnable(tap: l.tap, enable: false); CFMachPortInvalidate(l.tap); CFRunLoopStop(l.run) }
            shown.with { $0.picture = nil }
            return
        }
        guard loop.now == nil else { return }
        let me = Unmanaged.passUnretained(self).toOpaque()
        guard let tap = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .tailAppendEventTap, options: .listenOnly, eventsOfInterest: CGEventMask(1 << CGEventType.keyDown.rawValue), callback: { _, type, event, me in
            let s = Unmanaged<Shortcuts>.fromOpaque(me!).takeUnretainedValue()
            if type == .tapDisabledByTimeout || type == .tapDisabledByUserInput { if let l = s.loop.now { CGEvent.tapEnable(tap: l.tap, enable: true) } } else { s.pressed(event) }
            return Unmanaged.passUnretained(event)
        }, userInfo: me) else { return }
        let ready = DispatchSemaphore(value: 0)
        let t = Thread {
            CFRunLoopAddSource(CFRunLoopGetCurrent(), CFMachPortCreateRunLoopSource(nil, tap, 0), .commonModes)
            self.loop.with { $0 = (CFRunLoopGetCurrent(), tap) }
            ready.signal()
            CFRunLoopRun()
        }
        t.name = "bloodcast.shortcuts"
        t.start()
        ready.wait()
    }

    private func pressed(_ e: CGEvent) {
        let f = e.flags, code = Int32(e.getIntegerValueField(.keyboardEventKeycode))
        guard f.contains(.maskCommand) || f.contains(.maskControl) || code == 53 else { return }
        // While any app asks for a password, macOS says so here, and nothing is shown.
        guard !IsSecureEventInputEnabled(), !Pointer.ours.now, e.getIntegerValueField(.keyboardEventAutorepeat) == 0 else { return }
        var n = 0, unit: UniChar = 0
        e.keyboardGetUnicodeString(maxStringLength: 1, actualStringLength: &n, unicodeString: &unit)
        // With Control held, letters arrive as control characters.
        let letter = UInt32(n == 1 ? (unit > 0 && unit < 27 ? unit + 64 : unit) : 0)
        show(code, letter, f)
    }

    func show(_ code: Int32, _ letter: UInt32, _ f: CGEventFlags) {
        let mods: Int32 = (f.contains(.maskCommand) ? 1 : 0) | (f.contains(.maskControl) ? 2 : 0) | (f.contains(.maskAlternate) ? 4 : 0) | (f.contains(.maskShift) ? 8 : 0)
        var b = [UInt8](repeating: 0, count: 64)
        let n = Int(motion_shortcut(code, letter, mods, &b, 64))
        guard n > 0, n <= 64 else { return }
        let text = String(decoding: b[0..<n], as: UTF8.self)
        if shown.now.text != text || shown.now.picture == nil {
            let p = Shortcuts.draw(text.split(separator: "\n").map(String.init))
            shown.with { $0.picture = p; $0.text = text }
        }
        shown.with { $0.count += 1 }
    }

    /// Dark keycaps on nothing, at twice the size they have on a 1080p stream.
    private static func draw(_ caps: [String]) -> CVPixelBuffer? {
        let k: CGFloat = 2, high: CGFloat = 60 * k, gap: CGFloat = 8 * k, room: CGFloat = 6 * k
        let texts = caps.map { c in NSAttributedString(string: c, attributes: [.font: NSFont.systemFont(ofSize: (c.count > 1 ? 22 : 29) * k, weight: .medium), .foregroundColor: NSColor(white: 0.97, alpha: 1)]) }
        let wide = texts.map { max($0.size().width + 30 * k, high) }
        let w = Int(wide.reduce(0, +) + gap * CGFloat(caps.count - 1) + room * 2), h = Int(high + room * 2)
        return drawn(w, h) { c in
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
            var x = room
            for (t, cw) in zip(texts, wide) {
                let box = NSRect(x: x, y: room, width: cw, height: high)
                let path = NSBezierPath(roundedRect: box, xRadius: 13 * k, yRadius: 13 * k)
                NSColor(srgbRed: 0.11, green: 0.11, blue: 0.12, alpha: 0.86).setFill()
                path.fill()
                NSColor(white: 1, alpha: 0.18).setStroke()
                let line = NSBezierPath(roundedRect: box.insetBy(dx: k / 2, dy: k / 2), xRadius: 12.5 * k, yRadius: 12.5 * k)
                line.lineWidth = k
                line.stroke()
                let s = t.size()
                t.draw(at: NSPoint(x: box.midX - s.width / 2, y: box.midY - s.height / 2))
                x += cw + gap
            }
            NSGraphicsContext.restoreGraphicsState()
        }
    }
}
