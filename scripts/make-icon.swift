// Draws assets/AppIcon.icns.   swift scripts/make-icon.swift
import AppKit

func drop(_ c: CGPoint, _ r: CGFloat) -> CGPath {
    // A circle with a pointed top: the same mark as in the window's header.
    let p = CGMutablePath(), tip = CGPoint(x: c.x, y: c.y + r * 2.05)
    let a = CGFloat.pi * 0.12, k = r * 0.6   // the sides leave the circle along its tangent
    let right = CGPoint(x: c.x + r * cos(a), y: c.y + r * sin(a)), left = CGPoint(x: c.x - r * cos(a), y: right.y)
    p.move(to: tip)
    p.addCurve(to: right, control1: CGPoint(x: c.x + r * 0.22, y: c.y + r * 1.62), control2: CGPoint(x: right.x - k * sin(a), y: right.y + k * cos(a)))
    p.addArc(center: c, radius: r, startAngle: a, endAngle: .pi - a, clockwise: true)
    p.addCurve(to: tip, control1: CGPoint(x: left.x + k * sin(a), y: left.y + k * cos(a)), control2: CGPoint(x: c.x - r * 0.22, y: c.y + r * 1.62))
    p.closeSubpath()
    return p
}
func rgb(_ v: Int, _ a: CGFloat = 1) -> CGColor { CGColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: a) }

func draw(_ px: Int) -> Data {
    let c = CGContext(data: nil, width: px, height: px, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    c.scaleBy(x: CGFloat(px) / 1024, y: CGFloat(px) / 1024)
    let plate = CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824), cornerWidth: 186, cornerHeight: 186, transform: nil)
    c.setShadow(offset: CGSize(width: 0, height: -10 * CGFloat(px) / 1024), blur: 24 * CGFloat(px) / 1024, color: rgb(0, 0.35))
    c.addPath(plate); c.setFillColor(rgb(0x1C1C1E)); c.fillPath()
    c.setShadow(offset: .zero, blur: 0, color: nil)
    c.addPath(plate); c.setStrokeColor(rgb(0xFFFFFF, 0.10)); c.setLineWidth(4); c.strokePath()
    let middle = CGPoint(x: 512, y: 430)
    c.addPath(drop(middle, 176)); c.setFillColor(rgb(0xFF3B30)); c.fillPath()
    c.setFillColor(rgb(0xFFFFFF)); c.fillEllipse(in: CGRect(x: middle.x - 66, y: middle.y - 66, width: 132, height: 132))
    return NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])!
}

let set = FileManager.default.temporaryDirectory.appendingPathComponent("AppIcon-\(getpid()).iconset")
try! FileManager.default.createDirectory(at: set, withIntermediateDirectories: true)
for s in [16, 32, 128, 256, 512] {
    try! draw(s).write(to: set.appendingPathComponent("icon_\(s)x\(s).png"))
    try! draw(s * 2).write(to: set.appendingPathComponent("icon_\(s)x\(s)@2x.png"))
}
try! draw(512).write(to: URL(fileURLWithPath: "assets/icon.png"))
let p = try! Process.run(URL(fileURLWithPath: "/usr/bin/iconutil"), arguments: ["-c", "icns", set.path, "-o", "assets/AppIcon.icns"])
p.waitUntilExit()
try? FileManager.default.removeItem(at: set)
exit(p.terminationStatus)
