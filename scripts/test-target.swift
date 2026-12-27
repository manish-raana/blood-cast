import AppKit
let a = NSApplication.shared; a.setActivationPolicy(.accessory)
let w = NSWindow(contentRect: NSRect(x: 30, y: 60, width: 420, height: 260), styleMask: [.titled], backing: .buffered, defer: false)
w.title = "BloodCast target"; w.backgroundColor = NSColor(srgbRed: 0, green: 1, blue: 1, alpha: 1); w.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
w.orderFrontRegardless()
DispatchQueue.main.asyncAfter(deadline: .now() + (Double(CommandLine.arguments.dropFirst().first ?? "5") ?? 5)) { exit(0) }
a.run()
