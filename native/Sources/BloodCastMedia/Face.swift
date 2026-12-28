import CoreMedia
import Vision

/// Where a face is, as the shader wants it: x and y in heights of the webcam picture, from the top left.
/// Matches `Face` in the shader.
struct Face {
    var oval = SIMD4<Float>()                               // middle and half size
    var eyeA = SIMD4<Float>(), eyeB = SIMD4<Float>()
    var keepA = SIMD4<Float>(), keepB = SIMD4<Float>()      // each eye together with its brow
    var mouth = SIMD4<Float>()
    var turn = SIMD2<Float>(1, 0)                           // cosine and sine of the head's tilt
    /// This person's own skin: its share of red and green, and how bright it is. What counts as skin is
    /// measured on them, not assumed.
    var skin = SIMD2<Float>()
    var light: Float = 0
    /// Fades in when a face is found and out when it is gone.
    var on: Float = 0
    var spare = SIMD2<Float>()
}

/// Finds faces in webcam pictures, for the touch-up. Apple's Vision does it on this Mac. It says where a
/// face is, not whose, and nothing is kept.
final class FaceFinder: @unchecked Sendable {
    static let most = 3
    private let queue = DispatchQueue(label: "bloodcast.face", qos: .userInteractive)
    private let vision = VNSequenceRequestHandler()

    /// Answers on another thread. Ask for the next one only after that.
    func find(in picture: CVPixelBuffer, _ done: @escaping @Sendable ([Face]) -> Void) {
        let b = Carry(picture)
        queue.async { done(autoreleasepool { self.look(at: b.value) }) }
    }

    private func look(at b: CVPixelBuffer) -> [Face] {
        let ask = VNDetectFaceLandmarksRequest()
        guard (try? vision.perform([ask], on: b)) != nil else { return [] }
        let largest = (ask.results ?? []).sorted { $0.boundingBox.height > $1.boundingBox.height }.prefix(Self.most)
        return largest.compactMap { Self.face($0, b) }
    }

    private static func face(_ f: VNFaceObservation, _ b: CVPixelBuffer) -> Face? {
        guard f.confidence > 0.4, let l = f.landmarks, let left = l.leftEye, let right = l.rightEye, let lips = l.outerLips else { return nil }
        let aspect = CGFloat(CVPixelBufferGetWidth(b)) / CGFloat(CVPixelBufferGetHeight(b))
        let box = f.boundingBox
        /// Vision counts from the bottom left corner of the face's box.
        func points(_ r: VNFaceLandmarkRegion2D?) -> [CGPoint] {
            (r?.normalizedPoints ?? []).map { CGPoint(x: (box.minX + $0.x * box.width) * aspect, y: 1 - box.minY - $0.y * box.height) }
        }
        func middle(_ p: [CGPoint]) -> CGPoint {
            let n = CGFloat(max(p.count, 1))
            return CGPoint(x: p.reduce(0) { $0 + $1.x } / n, y: p.reduce(0) { $0 + $1.y } / n)
        }
        let eyes = [middle(points(left)), middle(points(right))].sorted { $0.x < $1.x }
        let dx = eyes[1].x - eyes[0].x, dy = eyes[1].y - eyes[0].y, apart = hypot(dx, dy)
        guard apart > 0.01 else { return nil }
        let c = dx / apart, s = dy / apart
        /// The middle and half size of some points, in the direction of the tilted head.
        func around(_ p: [CGPoint], _ wide: CGFloat, _ high: CGFloat) -> SIMD4<Float> {
            let u = p.map { $0.x * c + $0.y * s }, v = p.map { $0.y * c - $0.x * s }
            guard let u0 = u.min(), let u1 = u.max(), let v0 = v.min(), let v1 = v.max() else { return .zero }
            let mu = (u0 + u1) / 2, mv = (v0 + v1) / 2
            let x = mu * c - mv * s, y = mu * s + mv * c, rx = (u1 - u0) / 2 * wide, ry = (v1 - v0) / 2 * high
            return SIMD4(Float(x), Float(y), Float(rx), Float(ry))
        }
        var a = Face()
        let w = box.width * aspect, h = box.height
        // Vision's box ends at the brows; the forehead belongs to the face, too.
        let ox = box.midX * aspect + s * h * 0.1, oy = 1 - box.midY - c * h * 0.1
        a.oval = SIMD4(Float(ox), Float(oy), Float(w * 0.6), Float(h * 0.75))
        a.turn = SIMD2(Float(c), Float(s))
        let sides = [(points(left), points(l.leftEyebrow)), (points(right), points(l.rightEyebrow))].sorted { ($0.0.first?.x ?? 0) < ($1.0.first?.x ?? 0) }
        // A closed eye is a line; its ellipse still needs some height.
        func eye(_ p: [CGPoint]) -> SIMD4<Float> { var e = around(p, 1.1, 1.2); e.w = max(e.w, e.z * 0.3); return e }
        a.eyeA = eye(sides[0].0); a.eyeB = eye(sides[1].0)
        a.keepA = around(sides[0].0 + sides[0].1, 1.1, 1.1); a.keepB = around(sides[1].0 + sides[1].1, 1.1, 1.1)
        a.mouth = around(points(lips), 1.1, 1.2)

        // Both cheeks, below the eyes and above where a beard grows, and the bridge of the nose.
        let mouth = CGPoint(x: CGFloat(a.mouth.x), y: CGFloat(a.mouth.y)), bridge = CGPoint(x: (eyes[0].x + eyes[1].x) / 2, y: (eyes[0].y + eyes[1].y) / 2)
        func down(_ from: CGPoint, _ k: CGFloat) -> CGPoint { CGPoint(x: from.x + (mouth.x - bridge.x) * k, y: from.y + (mouth.y - bridge.y) * k) }
        let seen = colors(b, [down(eyes[0], 0.5), down(eyes[1], 0.5), down(bridge, 0.3)].map { CGPoint(x: $0.x / aspect, y: $0.y) }, Int(apart * CGFloat(CVPixelBufferGetHeight(b)) * 0.08))
        let sum = seen.x + seen.y + seen.z
        guard sum > 0.06 else { return nil }
        a.skin = SIMD2(seen.x / sum, seen.y / sum)
        a.light = 0.2126 * seen.x + 0.7152 * seen.y + 0.0722 * seen.z
        a.on = 1
        return a
    }

    /// The average colour around some points of a picture.
    private static func colors(_ b: CVPixelBuffer, _ at: [CGPoint], _ reach: Int) -> SIMD3<Float> {
        CVPixelBufferLockBaseAddress(b, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(b, .readOnly) }
        let w = CVPixelBufferGetWidth(b), h = CVPixelBufferGetHeight(b), planar = CVPixelBufferGetPlaneCount(b) == 2
        guard let p = planar ? CVPixelBufferGetBaseAddressOfPlane(b, 0) : CVPixelBufferGetBaseAddress(b) else { return .zero }
        let q = planar ? CVPixelBufferGetBaseAddressOfPlane(b, 1) : nil
        let row = planar ? CVPixelBufferGetBytesPerRowOfPlane(b, 0) : CVPixelBufferGetBytesPerRow(b), row2 = planar ? CVPixelBufferGetBytesPerRowOfPlane(b, 1) : 0
        var sum = SIMD3<Float>(), n: Float = 0
        let step = max(reach / 4, 1)
        for c in at { for j in -4...4 { for i in -4...4 {
            let x = Int(c.x * CGFloat(w)) + i * step, y = Int(c.y * CGFloat(h)) + j * step
            guard x >= 0, y >= 0, x < w, y < h else { continue }
            if let q {
                let l = (Float(p.load(fromByteOffset: y * row + x, as: UInt8.self)) - 16) / 219
                let k = y / 2 * row2 + x / 2 * 2
                let u = (Float(q.load(fromByteOffset: k, as: UInt8.self)) - 128) / 224, v = (Float(q.load(fromByteOffset: k + 1, as: UInt8.self)) - 128) / 224
                let green = l - 0.1873 * u - 0.4681 * v
                sum += SIMD3(l + 1.5748 * v, green, l + 1.8556 * u)
            } else {
                let k = y * row + x * 4
                let blue = p.load(fromByteOffset: k, as: UInt8.self), green = p.load(fromByteOffset: k + 1, as: UInt8.self), red = p.load(fromByteOffset: k + 2, as: UInt8.self)
                sum += SIMD3(Float(red), Float(green), Float(blue)) / 255
            }
            n += 1
        } } }
        return n == 0 ? .zero : (sum / n).clamped(lowerBound: .zero, upperBound: .one)
    }

    /// The faces that are shown move towards the ones just found: at once when a head moves, slowly when it
    /// is still, so nothing trembles.
    static func follow(_ was: [Face], _ found: [Face]) -> [Face] {
        var left = found, out: [Face] = []
        for var f in was {
            guard let i = left.indices.min(by: { gap(left[$0], f) < gap(left[$1], f) }), gap(left[i], f) < f.oval.z * 1.2 else {
                f.on -= 0.125
                if f.on > 0 { out.append(f) }
                continue
            }
            let n = left.remove(at: i), k = min(0.35 + gap(n, f) / f.oval.z * 8, 1)
            func to<V: SIMD>(_ a: V, _ b: V, _ k: Float) -> V where V.Scalar == Float { a + (b - a) * k }
            f.oval = to(f.oval, n.oval, k); f.mouth = to(f.mouth, n.mouth, k); f.turn = to(f.turn, n.turn, k)
            f.eyeA = to(f.eyeA, n.eyeA, k); f.eyeB = to(f.eyeB, n.eyeB, k); f.keepA = to(f.keepA, n.keepA, k); f.keepB = to(f.keepB, n.keepB, k)
            f.skin = to(f.skin, n.skin, 0.1); f.light += (n.light - f.light) * 0.1
            f.on = min(f.on + 0.125, 1)
            out.append(f)
        }
        for var n in left where out.count < most { n.on = 0.125; out.append(n) }
        return out
    }
    /// Whether every face stayed where it was, within a hundredth of its width, and none comes or goes.
    static func rests(_ was: [Face], _ now: [Face]) -> Bool {
        was.count == now.count && zip(was, now).allSatisfy { $1.on == 1 && gap($0, $1) < $1.oval.z * 0.02 && abs($0.turn.y - $1.turn.y) < 0.02 }
    }
    private static func gap(_ a: Face, _ b: Face) -> Float { hypotf(a.oval.x - b.oval.x, a.oval.y - b.oval.y) }
}
