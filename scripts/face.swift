// Draws a face with blemishes and shadows under the eyes, for the tests of the face filters. Vision
// takes it for a real one, so no photo of a person is needed.
//
//     swift scripts/face.swift light|dark FILE.png [DEGREES]      tilted by that much
import AppKit

let tones = ["light": (0.89, 0.70, 0.59), "dark": (0.40, 0.26, 0.19)]
guard CommandLine.arguments.count >= 3, let tone = tones[CommandLine.arguments[1]] else { fatalError("light|dark FILE.png") }
let space = CGColorSpace(name: CGColorSpace.sRGB)!
let c = CGContext(data: nil, width: 1280, height: 720, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
func color(_ r: Double, _ g: Double, _ b: Double, _ a: Double = 1) -> CGColor { CGColor(srgbRed: r, green: g, blue: b, alpha: a) }
func skin(_ k: Double, _ a: Double = 1) -> CGColor { color(min(tone.0 * k, 1), min(tone.1 * k, 1), min(tone.2 * k, 1), a) }
func box(_ x: Double, _ y: Double, _ w: Double, _ h: Double) -> CGRect { CGRect(x: x, y: y, width: w, height: h) }
func ball(_ r: CGRect, _ inner: CGColor, _ outer: CGColor) {
    c.saveGState()
    c.addEllipse(in: r); c.clip()
    c.translateBy(x: r.midX, y: r.midY); c.scaleBy(x: r.width / 2, y: r.height / 2)
    c.drawRadialGradient(CGGradient(colorsSpace: space, colors: [inner, outer] as CFArray, locations: [0, 1])!, startCenter: CGPoint(x: 0, y: 0.1), startRadius: 0, endCenter: .zero, endRadius: 1.05, options: [.drawsAfterEndLocation])
    c.restoreGState()
}
func curve(_ x: Double, _ half: Double, _ y: Double, _ bend: Double) { c.move(to: CGPoint(x: x - half, y: y)); c.addQuadCurve(to: CGPoint(x: x + half, y: y), control: CGPoint(x: x, y: y + bend)) }

// The room, with a pattern that has to stay as it is.
c.setFillColor(color(0.45, 0.5, 0.55)); c.fill(box(0, 0, 1280, 720))
c.setFillColor(color(0.6, 0.66, 0.7)); for i in 0..<32 where i % 2 == 0 { c.fill(box(Double(i) * 8, 0, 8, 720)) }
if CommandLine.arguments.count > 3, let tilt = Double(CommandLine.arguments[3]) {
    c.translateBy(x: 640, y: 385); c.rotate(by: tilt * .pi / 180); c.translateBy(x: -640, y: -385)
}
c.setFillColor(color(0.12, 0.08, 0.06)); c.fillEllipse(in: box(485, 250, 310, 420))
c.setFillColor(color(0.2, 0.25, 0.4)); c.fillEllipse(in: box(330, -300, 620, 480))
c.setFillColor(skin(0.78)); c.fill(box(575, 130, 130, 150))
ball(box(510, 200, 260, 370), skin(1.06), skin(0.78))
// Blemishes, the same ones each time.
var seed: UInt64 = 7
func next() -> Double { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return Double(seed >> 33) / Double(1 << 31) }
c.saveGState(); c.addEllipse(in: box(520, 210, 240, 350)); c.clip()
for _ in 0..<420 { let r = 1.5 + next() * 3; c.setFillColor(skin(next() < 0.5 ? 0.9 : 1.08, 0.8)); c.fillEllipse(in: box(515 + next() * 250, 205 + next() * 360, r * 2, r * 2)) }
c.restoreGState()
for x in [580.0, 700.0] {
    ball(box(x - 38, 366, 76, 36), skin(0.72, 0.75), skin(0.85, 0))
    c.saveGState()
    curve(x, 27, 408, 24); c.addQuadCurve(to: CGPoint(x: x - 27, y: 408), control: CGPoint(x: x, y: 392)); c.clip()
    c.setFillColor(color(0.8, 0.77, 0.74)); c.fill(box(x - 30, 380, 60, 60))
    c.setFillColor(color(0.3, 0.2, 0.12)); c.fillEllipse(in: box(x - 9, 401, 18, 18))
    c.setFillColor(.black); c.fillEllipse(in: box(x - 4, 406, 8, 8))
    c.restoreGState()
    c.setStrokeColor(color(0.1, 0.06, 0.05)); c.setLineWidth(3.5); curve(x, 28, 408, 26); c.strokePath()
    c.setLineWidth(10); c.setLineCap(.round); curve(x, 32, 444, 18); c.strokePath()
}
ball(box(612, 318, 56, 44), skin(1.1), skin(0.88))
c.setFillColor(skin(0.35)); for x in [628.0, 652.0] { c.fillEllipse(in: box(x - 6, 320, 12, 7)) }
curve(640, 48, 272, 28); c.addQuadCurve(to: CGPoint(x: 592, y: 272), control: CGPoint(x: 640, y: 236))
c.setFillColor(color(0.68 * tone.0 + 0.1, 0.3 * tone.0, 0.3 * tone.0)); c.fillPath()
c.setStrokeColor(color(0.3, 0.1, 0.1)); c.setLineWidth(3); curve(640, 48, 272, -8); c.strokePath()

let out = CGImageDestinationCreateWithURL(URL(fileURLWithPath: CommandLine.arguments[2]) as CFURL, "public.png" as CFString, 1, nil)!
CGImageDestinationAddImage(out, c.makeImage()!, nil)
CGImageDestinationFinalize(out)
