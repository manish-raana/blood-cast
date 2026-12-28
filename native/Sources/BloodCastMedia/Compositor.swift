import AppKit
import CBloodCast
import Metal
import MetalPerformanceShaders

/// Puts everything into one picture of the stream's size, in one pass on the GPU.
/// Where things go is decided in Blood (`motion/`); how they look is `BcStyle`.
/// Used only from the engine's queue.
final class Compositor {
    /// Everything in one picture, from back to front.
    struct Scene {
        var screen: ScreenCapture.Frame?
        /// The source's width in points, which gives the drawn cursor its size.
        var points = 1512.0
        var camera: CVPixelBuffer?
        /// Where the person is in `camera`. Without it nothing in the picture stays sharp when the style
        /// asks for another background: better all of it blurred than the room shown by mistake.
        var person: CVPixelBuffer?
        var faces: [Face] = []
        var at = motion_Frame()
        var style = BcStyle()
        var cursor: CursorImage?
        var keys: CVPixelBuffer?
        /// The message for privacy mode. It replaces the screen and everything drawn on it.
        var cover: String?
    }

    /// Matches `Layer` in the shader.
    private struct Layer {
        var box = SIMD4<Float>(), uv = SIMD4<Float>(0, 0, 1, 1), clip = SIMD4<Float>()
        var color = SIMD4<Float>(), color2 = SIMD4<Float>()
        var radius: Float = 0, soft: Float = 0, alpha: Float = 1
        var kind: Int32 = 0
        var masked: Int32 = 0
        var face: Int32 = 0
        var spare = SIMD2<Float>()
    }
    /// Matches `Touch` in the shader.
    private struct Touch {
        var skin: Float = 0, glow: Float = 0, eyes: Float = 0, aspect: Float = 1
        var look: Int32 = 0, count: Int32 = 0
        var spare = SIMD2<Int32>()
        var faces = (Face(), Face(), Face())
    }

    private let device = MTLCreateSystemDefaultDevice()
    private lazy var lane = device?.makeCommandQueue()
    private var pipe: MTLRenderPipelineState?
    private var cache: CVMetalTextureCache?
    /// For the texture slots a layer doesn't use.
    private var none: MTLTexture?
    private var soften: [Float: MPSImageGaussianBlur] = [:]
    private var pool: CVPixelBufferPool?
    private var size = (w: 0, h: 0)
    private var card: (text: String, buffer: CVPixelBuffer)?
    private var wall: (key: String, buffer: CVPixelBuffer)?
    /// Where pictures get small and out of focus: the screen, and the webcam.
    private var small: [Int: (from: MTLTexture, to: MTLTexture)] = [:]
    /// The pictures chosen as background, for the screen and for the webcam.
    var picture: (key: String, image: CGImage)?
    var room: (key: String, image: CGImage)?
    private var roomWall: (key: String, buffer: CVPixelBuffer)?

    /// Compiles the shader and draws one tiny picture with everything in it, so that nothing slow is
    /// left for the first seconds on air.
    func warmUp() {
        guard pipe == nil, let device else { return }
        guard let lib = try? device.makeLibrary(source: shaderSource, options: nil) else { return }
        let d = MTLRenderPipelineDescriptor()
        d.vertexFunction = lib.makeFunction(name: "corner")
        d.fragmentFunction = lib.makeFunction(name: "paint")
        let c = d.colorAttachments[0]!
        c.pixelFormat = .bgra8Unorm
        c.isBlendingEnabled = true
        c.sourceRGBBlendFactor = .one; c.sourceAlphaBlendFactor = .one
        c.destinationRGBBlendFactor = .oneMinusSourceAlpha; c.destinationAlphaBlendFactor = .oneMinusSourceAlpha
        pipe = try? device.makeRenderPipelineState(descriptor: d)
        CVMetalTextureCacheCreate(nil, nil, device, nil, &cache)
        none = device.makeTexture(descriptor: .texture2DDescriptor(pixelFormat: .bgra8Unorm, width: 1, height: 1, mipmapped: false))
        let was = size
        var s = Scene()
        s.screen = drawn(64, 36) { _ in }.map { .init(buffer: $0, content: CGRect(x: 0, y: 0, width: 64, height: 36)) }
        s.style.background = 3
        s.at.frame = motion_Box(x: 0.1, y: 0.1, w: 0.8, h: 0.8)
        s.at.content = motion_Box(x: 0, y: 0, w: 1, h: 1)
        _ = compose(80, 80, s) { _, _ in }
        if was.w > 0 { resize(was.w, was.h) }
    }

    private func resize(_ w: Int, _ h: Int) {
        guard size != (w, h) else { return }
        size = (w, h); card = nil; wall = nil; pool = nil
        let attrs: [CFString: Any] = [kCVPixelBufferPixelFormatTypeKey: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey: w, kCVPixelBufferHeightKey: h, kCVPixelBufferIOSurfacePropertiesKey: [:], kCVPixelBufferMetalCompatibilityKey: true]
        CVPixelBufferPoolCreate(nil, [kCVPixelBufferPoolMinimumBufferCountKey: 4] as CFDictionary, attrs as CFDictionary, &pool)
    }

    /// What viewers see while the screen is paused.
    func privacyCard(_ w: Int, _ h: Int, _ text: String) -> CVPixelBuffer? {
        resize(w, h)
        if let card, card.text == text { return card.buffer }
        let made = drawn(w, h) { c in
            let k = CGFloat(min(w, h)) / 1080
            func rgb(_ v: Int, _ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: CGFloat(v >> 16) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: a) }
            let mid = CGPoint(x: CGFloat(w) / 2, y: CGFloat(h) / 2)
            c.setFillColor(rgb(0x161617))
            c.fill(CGRect(x: 0, y: 0, width: w, height: h))
            // A faint light behind the message, so it doesn't look like a lost signal.
            if let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: [rgb(0x2C2C30), rgb(0x161617)] as CFArray, locations: [0, 1]) {
                c.drawRadialGradient(g, startCenter: mid, startRadius: 0, endCenter: mid, endRadius: CGFloat(max(w, h)) * 0.5, options: [])
            }
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
            let conf = NSImage.SymbolConfiguration(pointSize: 60 * k, weight: .medium).applying(.init(paletteColors: [NSColor(srgbRed: 1, green: 0x3B / 255, blue: 0x30 / 255, alpha: 1)]))
            if let i = NSImage(systemSymbolName: "drop.fill", accessibilityDescription: nil)?.withSymbolConfiguration(conf) {
                i.draw(in: NSRect(x: mid.x - i.size.width / 2, y: mid.y + 34 * k, width: i.size.width, height: i.size.height))
            }
            let style = NSMutableParagraphStyle()
            style.alignment = .center
            style.lineBreakMode = .byWordWrapping
            let s = NSAttributedString(string: text, attributes: [.font: NSFont.systemFont(ofSize: 48 * k, weight: .semibold), .foregroundColor: NSColor(srgbRed: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF7 / 255, alpha: 1), .paragraphStyle: style])
            let room = NSSize(width: CGFloat(w) * 0.76, height: CGFloat(h) * 0.4)
            let used = s.boundingRect(with: room, options: [.usesLineFragmentOrigin])
            s.draw(with: NSRect(x: mid.x - room.width / 2, y: mid.y - 12 * k - used.height, width: room.width, height: used.height), options: [.usesLineFragmentOrigin])
            NSGraphicsContext.restoreGraphicsState()
        }
        if let made { card = (text, made) }
        return made
    }

    /// Whether the screen's own buffer can go out as it is.
    private func untouched(_ w: Int, _ h: Int, _ s: Scene) -> CVPixelBuffer? {
        guard s.cover == nil, s.at.cam_alpha < 0.004 || s.camera == nil, s.keys == nil || s.at.keys_alpha < 0.004, s.style.cursor == 0, s.style.ripple == 0, s.style.highlight == 0, s.style.spotlight == 0, s.at.zoom == 1, s.at.content.w == 1, s.at.content.h == 1, s.at.frame.w == 1, s.at.frame.h == 1,
              let p = s.screen, CVPixelBufferGetWidth(p.buffer) == w, CVPixelBufferGetHeight(p.buffer) == h, p.content.width >= CGFloat(w) - 1, p.content.height >= CGFloat(h) - 1 else { return nil }
        return p.buffer
    }

    /// Tests make the GPU answer up to this much later, and not in order.
    private let lag = (ProcessInfo.processInfo.environment["BLOODCAST_TEST_GPU"].flatMap(Double.init) ?? 0) / 1000

    /// A picture. While `ready` is false the GPU still works on it, and nobody may read it yet.
    struct Made { let buffer: CVPixelBuffer, ready: Bool }

    /// Starts the picture without waiting for it: another app that keeps the GPU busy would otherwise
    /// hold up the pictures after this one, too. For a picture that isn't ready at once, `finished`
    /// follows on another thread with whether it worked and the seconds it took, waiting included.
    func compose(_ w: Int, _ h: Int, _ s: Scene, finished: @escaping @Sendable (Bool, Double) -> Void) -> Made? {
        let began = hostNow()
        resize(w, h)
        if let b = untouched(w, h, s) { return Made(buffer: b, ready: true) }
        guard let pool, let pipe, let cache, let none, let commands = lane?.makeCommandBuffer() else { return nil }
        var made: CVPixelBuffer?
        guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &made) == kCVReturnSuccess, let out = made, let target = texture(out, cache) else { return nil }
        // The textures have to live until the GPU is done.
        var kept: [CVMetalTexture] = [target.0]
        func load(_ b: CVPixelBuffer, _ plane: Int = 0) -> MTLTexture? { texture(b, cache, plane).map { kept.append($0.0); return $0.1 } }

        let W = Float(w), H = Float(h), all = SIMD4<Float>(0, 0, W, H)
        let screen = s.cover == nil ? s.screen : nil
        let shot = screen.flatMap { load($0.buffer) }
        var part = SIMD4<Float>(0, 0, 1, 1)
        if let screen {
            let bw = Float(CVPixelBufferGetWidth(screen.buffer)), bh = Float(CVPixelBufferGetHeight(screen.buffer))
            part = SIMD4(Float(screen.content.minX) / bw, Float(screen.content.minY) / bh, Float(screen.content.width) / bw, Float(screen.content.height) / bh)
        }
        let blurred = s.style.background == 3 ? shot.flatMap { blur(Layer(uv: part, kind: 1), [$0, nil, nil], (192, 108), 9, commands, pipe) } : nil
        // The webcam's picture as textures, and the layer that turns them into colours.
        var face: (Layer, [MTLTexture?])?, behind: MTLTexture?, even: MTLTexture?, touch = Touch()
        if let camera = s.camera, s.at.cam_alpha > 0.004 {
            let person = s.style.cam_back == 0 ? nil : s.person.flatMap { load($0) }
            if CVPixelBufferGetPlaneCount(camera) == 2 {
                let old = CVBufferCopyAttachment(camera, kCVImageBufferYCbCrMatrixKey, nil).map { CFEqual($0, kCVImageBufferYCbCrMatrix_ITU_R_601_4) } ?? false
                if let y = load(camera, 0), let c = load(camera, 1) { face = (Layer(kind: old ? 3 : 2), [y, c, person]) }
            } else if let t = load(camera) { face = (Layer(kind: 1), [t, nil, person]) }
            if let f = face, person != nil, s.style.cam_back >= 5 {
                var l = f.0
                l.masked = 2
                behind = lens(l, f.1, s.style.cam_back == 6, s.at.cam.h > 0.55 ? (800, 450) : (480, 270), commands, pipe)
            } else if let f = face, s.style.cam_back != 0, person == nil || s.style.cam_back <= 2 {
                var l = f.0
                l.masked = person == nil ? 0 : 2
                behind = blur(l, f.1, (320, 180), person != nil && s.style.cam_back == 1 ? 4 : 11, commands, pipe)
            }
            touch.look = s.style.cam_look
            if let f = face, !s.faces.isEmpty, s.style.cam_skin > 0 || s.style.cam_glow > 0 || s.style.cam_eyes > 0 {
                (touch.skin, touch.glow, touch.eyes) = (s.style.cam_skin, s.style.cam_glow, s.style.cam_eyes)
                touch.aspect = Float(CVPixelBufferGetWidth(camera)) / Float(CVPixelBufferGetHeight(camera))
                even = evened(f.0, f.1, s.faces.max { $0.oval.z < $1.oval.z }!, touch.aspect, commands, pipe)
                if even != nil {
                    touch.count = Int32(min(s.faces.count, FaceFinder.most))
                    withUnsafeMutableBytes(of: &touch.faces) { to in s.faces.prefix(FaceFinder.most).withUnsafeBytes { to.copyMemory(from: $0) } }
                }
            }
            if touch.count > 0 || touch.look != 0 { face?.0.face = touch.count > 0 ? 1 : 2 }
            if s.style.cam_back != 0 { face?.0.masked = 1 }
        }

        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = target.1
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
        pass.colorAttachments[0].storeAction = .store
        guard let e = commands.makeRenderCommandEncoder(descriptor: pass) else { return nil }
        e.setRenderPipelineState(pipe)
        var canvas = SIMD2<Float>(W, H)
        e.setVertexBytes(&canvas, length: 8, index: 1)
        e.setFragmentBytes(&touch, length: MemoryLayout<Touch>.stride, index: 1)
        e.setFragmentTexture(even ?? none, index: 3)
        func draw(_ l: Layer, _ a: MTLTexture? = nil, _ b: MTLTexture? = nil, _ mask: MTLTexture? = nil) {
            var l = l
            if l.clip.z == 0 { l.clip = l.box }
            e.setVertexBytes(&l, length: MemoryLayout<Layer>.stride, index: 0)
            e.setFragmentBytes(&l, length: MemoryLayout<Layer>.stride, index: 0)
            // Every texture slot has to hold something, used or not.
            e.setFragmentTexture(a ?? none, index: 0)
            e.setFragmentTexture(b ?? none, index: 1)
            e.setFragmentTexture(mask ?? none, index: 2)
            e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        }
        func box(_ b: motion_Box) -> SIMD4<Float> { SIMD4(Float(b.x) * W, Float(b.y) * H, Float(b.w) * W, Float(b.h) * H) }
        /// Edges that rest on whole pixels are sharp; moving ones may fall between.
        func snapped(_ b: SIMD4<Float>) -> SIMD4<Float> {
            guard s.at.moving == 0 else { return b }
            let x = b.x.rounded(), y = b.y.rounded()
            return SIMD4(x, y, (b.x + b.z).rounded() - x, (b.y + b.w).rounded() - y)
        }
        func shadow(_ b: SIMD4<Float>, _ r: Float, _ strength: Float) {
            guard strength > 0.004 else { return }
            let soft = 0.045 * H, at = SIMD4(b.x, b.y + 0.012 * H, b.z, b.w)
            draw(Layer(box: SIMD4(at.x - soft, at.y - soft, at.z + 2 * soft, at.w + 2 * soft), clip: at, color: SIMD4(0, 0, 0, strength), radius: r, soft: soft, kind: 4))
        }

        // 1. Background, wherever the screen doesn't reach.
        let frame = snapped(box(s.at.frame)), round = Float(s.at.radius) * H
        if s.cover != nil {
            if let c = privacyCard(w, h, s.cover!), let t = load(c) { draw(Layer(box: all, kind: 1), t) }
        } else if frame != all || s.at.content.w < 0.999 || s.at.content.h < 0.999 {
            switch s.style.background {
            case 1, 2: draw(Layer(box: all, color: color(s.style.color_a), color2: color(s.style.background == 1 ? s.style.color_a : s.style.color_b), kind: 0))
            case 3: if let blurred { draw(Layer(box: all, kind: 1), blurred); draw(Layer(box: all, color: SIMD4(0, 0, 0, 0.28), color2: SIMD4(0, 0, 0, 0.28), kind: 0)) }
            case 4: if let b = wallpaper(w, h), let t = load(b) { draw(Layer(box: all, kind: 1), t) }
            default: break
            }
        }

        // 2. The screen, moved and magnified, with what belongs to it.
        func drawScreen() {
            guard let shot else { return }
            let k = s.at.content
            let body = SIMD4(frame.x + Float(k.x) * frame.z, frame.y + Float(k.y) * frame.w, Float(k.w) * frame.z, Float(k.h) * frame.w)
            // A screen narrower than its frame leaves bars; the corners and the shadow follow the screen.
            let x0 = max(body.x, frame.x), y0 = max(body.y, frame.y)
            let seen = snapped(SIMD4(x0, y0, min(body.x + body.z, frame.x + frame.z) - x0, min(body.y + body.w, frame.y + frame.w) - y0))
            shadow(seen, round, Float(s.at.shadow))
            draw(Layer(box: body, uv: part, clip: seen, radius: round, kind: 1), shot)
            func spot(_ x: Double, _ y: Double) -> SIMD2<Float> { SIMD2(body.x + Float(x) * body.z, body.y + Float(y) * body.w) }
            let at = spot(s.at.cursor_x, s.at.cursor_y)
            // Output pixels for one point of the source, magnification included.
            let point = body.z / Float(max(s.points, 1))
            if s.style.spotlight != 0 {
                draw(Layer(box: seen, uv: SIMD4(at.x, at.y, 0.17 * H, 0), clip: seen, color: SIMD4(0, 0, 0, 0.5 * Float(s.at.cursor_alpha)), radius: round, kind: 6))
            }
            if s.style.highlight != 0 {
                let r = 26 * point * s.style.cursor_size
                var c = color(s.style.cursor_color); c.w = 0.3 * Float(s.at.cursor_alpha)
                draw(Layer(box: SIMD4(at.x - r, at.y - r, 2 * r, 2 * r), clip: seen, color: c, radius: round, kind: 8))
            }
            if s.style.ripple != 0 {
                for q in [s.at.ripples.0, s.at.ripples.1, s.at.ripples.2, s.at.ripples.3] where q.age < 1 {
                    let u = Float(q.age), out = 1 - (1 - u) * (1 - u) * (1 - u)
                    let r = (6 + 26 * out) * point * max(s.style.cursor_size, 1), p = spot(q.x, q.y)
                    var c = color(s.style.cursor_color); c.w = 0.85 * (1 - u) * (1 - u)
                    draw(Layer(box: SIMD4(p.x - r, p.y - r, 2 * r, 2 * r), clip: seen, color: c, radius: round, soft: 0.16 - 0.08 * u, kind: 5))
                }
            }
            if s.style.cursor != 0, let c = s.cursor, let t = load(c.buffer), s.at.cursor_alpha > 0.004 {
                let k = point * s.style.cursor_size * Float(s.at.cursor_scale)
                draw(Layer(box: SIMD4(at.x - Float(c.hot.x) * k, at.y - Float(c.hot.y) * k, Float(c.size.width) * k, Float(c.size.height) * k), clip: seen, radius: round, alpha: Float(s.at.cursor_alpha), kind: 1), t)
            }
            if s.style.border > 0, frame != all { draw(Layer(box: seen, color: SIMD4(1, 1, 1, s.style.border), radius: round, soft: max(H / 720, 1), kind: 7)) }
        }

        // 3. The webcam. It is never magnified with the screen.
        func drawCamera(_ share: Float, front: Bool) {
            guard let camera = s.camera, let face else { return }
            let b = snapped(box(s.at.cam)), r = min(Float(s.at.cam_radius) * H, min(b.z, b.w) / 2)
            let cw = Float(CVPixelBufferGetWidth(camera)), ch = Float(CVPixelBufferGetHeight(camera))
            let k = max(b.z / cw, b.w / ch), tw = b.z / k / cw, th = b.w / k / ch
            var uv = SIMD4((1 - tw) / 2, (1 - th) / 2, tw, th)
            if s.style.cam_mirror != 0 { uv.x += uv.z; uv.z = -uv.z }
            let alpha = Float(s.at.cam_alpha) * (front ? share : 1)
            // The coloured frame is a larger shape behind the picture.
            let t = b == all ? 0 : s.style.cam_frame * H, outer = SIMD4(b.x - t, b.y - t, b.z + 2 * t, b.w + 2 * t)
            shadow(outer, r + t, s.style.cam_shadow * Float(s.at.cam_alpha) * share)
            if t > 0 { draw(Layer(box: outer, color: color(s.style.frame_a), color2: color(s.style.frame_b), radius: r + t, alpha: alpha, kind: 0)) }
            // Then what is behind the person, and the person, or simply the picture.
            if let behind { draw(Layer(box: b, uv: uv, radius: r, soft: face.1[2] == nil ? 0 : s.style.cam_dim, alpha: alpha, kind: 9, face: touch.look != 0 ? 2 : 0), behind) }
            else if s.style.cam_back == 4, let p = roomPicture(), let t = load(p) {
                let k = max(b.z / 1280, b.w / 720), tw = b.z / k / 1280, th = b.w / k / 720
                draw(Layer(box: b, uv: SIMD4((1 - tw) / 2, (1 - th) / 2, tw, th), radius: r, alpha: alpha, kind: 1), t)
            } else if s.style.cam_back != 0 { draw(Layer(box: b, color: color(s.style.cam_a), color2: color(s.style.cam_b), radius: r, alpha: alpha, kind: 0)) }
            if s.style.cam_back == 0 || face.1[2] != nil {
                var l = face.0
                l.box = b; l.uv = uv; l.radius = r; l.alpha = alpha
                draw(l, face.1[0], face.1[1], face.1[2])
            }
            if s.style.cam_border > 0, b != all { draw(Layer(box: b, color: SIMD4(1, 1, 1, s.style.cam_border), radius: r, soft: max(H / 540, 1), alpha: alpha, kind: 7)) }
        }

        // The smaller of the two is in front: in the presenter layout that is the screen. While one
        // layout turns into another the webcam fades through the screen instead of jumping.
        let smaller = min(max(Float(s.at.frame.w * s.at.frame.h - s.at.cam.w * s.at.cam.h + 0.6) / 0.7, 0), 1)
        let front = screen == nil ? 1 : max(smaller * smaller * (3 - 2 * smaller), Float(s.at.cam_front))
        if front < 1 { drawCamera(1 - front, front: false) }
        // Nothing of the screen is drawn under a webcam that covers all of it.
        let covered = face != nil && front > 0.996 && s.at.cam_alpha > 0.996 && snapped(box(s.at.cam)) == all && s.at.cam_radius < 0.0005
        if !covered { drawScreen() }
        if front > 0 { drawCamera(front, front: true) }

        // 4. The shortcut. It only ever holds combinations that Blood allowed.
        if s.cover == nil, let keys = s.keys, s.at.keys_alpha > 0.004, let t = load(keys) {
            let k = Float(min(w, h)) / 1080 * s.style.keys_size * (0.94 + 0.06 * Float(s.at.keys_alpha))
            let kw = Float(CVPixelBufferGetWidth(keys)) / 2 * k, kh = Float(CVPixelBufferGetHeight(keys)) / 2 * k
            let x = min(max(Float(s.at.keys_x) * W, kw / 2 + 0.02 * W), W - kw / 2 - 0.02 * W)
            draw(Layer(box: SIMD4(x - kw / 2, Float(s.at.keys_y) * H - kh / 2, kw, kh), alpha: Float(s.at.keys_alpha), kind: 1), t)
        }
        e.endEncoding()
        nonisolated(unsafe) let held = kept
        let lag = self.lag
        commands.addCompletedHandler { c in
            let worked = c.status == .completed
            withExtendedLifetime(held) {}
            guard lag > 0 else { return finished(worked, hostNow() - began) }
            DispatchQueue.global(qos: .userInteractive).asyncAfter(deadline: .now() + .random(in: lag / 2...lag)) { finished(worked, hostNow() - began) }
        }
        commands.commit()
        return Made(buffer: out, ready: false)
    }

    private func color(_ v: UInt32) -> SIMD4<Float> { SIMD4(Float(v >> 16 & 255) / 255, Float(v >> 8 & 255) / 255, Float(v & 255) / 255, 1) }

    private func texture(_ b: CVPixelBuffer, _ cache: CVMetalTextureCache, _ plane: Int = 0) -> (CVMetalTexture, MTLTexture)? {
        let planar = CVPixelBufferGetPlaneCount(b) > 0, gray = CVPixelBufferGetPixelFormatType(b) == kCVPixelFormatType_OneComponent8
        let w = planar ? CVPixelBufferGetWidthOfPlane(b, plane) : CVPixelBufferGetWidth(b), h = planar ? CVPixelBufferGetHeightOfPlane(b, plane) : CVPixelBufferGetHeight(b)
        var t: CVMetalTexture?
        let how = [kCVMetalTextureUsage: MTLTextureUsage([.shaderRead, .renderTarget]).rawValue] as CFDictionary
        guard CVMetalTextureCacheCreateTextureFromImage(nil, cache, b, planar || gray ? nil : how, planar ? (plane == 0 ? .r8Unorm : .rg8Unorm) : gray ? .r8Unorm : .bgra8Unorm, w, h, planar ? plane : 0, &t) == kCVReturnSuccess, let t, let m = CVMetalTextureGetTexture(t) else { return nil }
        return (t, m)
    }

    /// A picture, small and out of focus. At this size the blur costs next to nothing.
    private func blur(_ layer: Layer, _ from: [MTLTexture?], _ size: (Int, Int), _ sigma: Float, _ commands: MTLCommandBuffer, _ pipe: MTLRenderPipelineState) -> MTLTexture? {
        guard let device, let to = shrunk(layer, from, size, commands, pipe) else { return nil }
        let lens = soften[sigma] ?? MPSImageGaussianBlur(device: device, sigma: sigma)
        lens.edgeMode = .clamp
        soften[sigma] = lens
        lens.encode(commandBuffer: commands, sourceTexture: to.from, destinationTexture: to.to)
        return to.to
    }

    /// What is behind the person, out of focus as a camera's lens would leave it. `wide` is a lens that is open
    /// further, which turns lights into discs.
    private func lens(_ layer: Layer, _ from: [MTLTexture?], _ wide: Bool, _ size: (Int, Int), _ commands: MTLCommandBuffer, _ pipe: MTLRenderPipelineState) -> MTLTexture? {
        guard let t = shrunk(layer, from, size, commands, pipe) else { return nil }
        let r: Float = wide ? 0.05 : 0.034, glow: Float = wide ? 45 : 5, aspect = Float(size.0) / Float(size.1)
        render(Layer(color: SIMD4(r / aspect, r, glow, wide ? 144 : 96), kind: 11), [t.from], t.to, commands, pipe)
        // The second time only closes the gaps between the first one's samples.
        render(Layer(color: SIMD4(r * 0.16 / aspect, r * 0.16, 0, 16), kind: 11), [t.to], t.from, commands, pipe)
        return t.from
    }

    /// The webcam picture without its small marks, for skin. Edges stay where they are.
    private func evened(_ layer: Layer, _ from: [MTLTexture?], _ face: Face, _ aspect: Float, _ commands: MTLCommandBuffer, _ pipe: MTLRenderPipelineState) -> MTLTexture? {
        guard let t = shrunk(layer, from, (640, 360), commands, pipe) else { return nil }
        // It reaches as far as a mark can be wide, which depends on how large the face is.
        let step = face.oval.z * 0.17 / 6, edge = max(face.light * face.light, 0.01) * 0.036
        render(Layer(color: SIMD4(step / aspect, 0, edge, 0), kind: 10), [t.from], t.to, commands, pipe)
        render(Layer(color: SIMD4(0, step, edge, 0), kind: 10), [t.to], t.from, commands, pipe)
        return t.from
    }

    /// Draws a layer into a small texture. There is a second one of the same size to go on with.
    private func shrunk(_ layer: Layer, _ from: [MTLTexture?], _ size: (Int, Int), _ commands: MTLCommandBuffer, _ pipe: MTLRenderPipelineState) -> (from: MTLTexture, to: MTLTexture)? {
        guard let device else { return nil }
        if small[size.0] == nil {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: size.0, height: size.1, mipmapped: false)
            d.usage = [.shaderRead, .shaderWrite, .renderTarget]; d.storageMode = .private
            guard let a = device.makeTexture(descriptor: d), let b = device.makeTexture(descriptor: d) else { return nil }
            small[size.0] = (a, b)
        }
        guard let to = small[size.0] else { return nil }
        render(layer, from, to.from, commands, pipe)
        return to
    }

    /// Fills a texture with one layer.
    private func render(_ layer: Layer, _ from: [MTLTexture?], _ to: MTLTexture, _ commands: MTLCommandBuffer, _ pipe: MTLRenderPipelineState) {
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = to; pass.colorAttachments[0].loadAction = .clear; pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        guard let e = commands.makeRenderCommandEncoder(descriptor: pass) else { return }
        let w = Float(to.width), h = Float(to.height)
        var canvas = SIMD2<Float>(w, h), l = layer, touch = Touch()
        l.box = SIMD4(0, 0, w, h); l.clip = SIMD4(-9, -9, w + 18, h + 18)
        e.setRenderPipelineState(pipe)
        e.setVertexBytes(&l, length: MemoryLayout<Layer>.stride, index: 0)
        e.setVertexBytes(&canvas, length: 8, index: 1)
        e.setFragmentBytes(&l, length: MemoryLayout<Layer>.stride, index: 0)
        e.setFragmentBytes(&touch, length: MemoryLayout<Touch>.stride, index: 1)
        for i in 0..<4 { e.setFragmentTexture((i < from.count ? from[i] : nil) ?? none, index: i) }
        e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        e.endEncoding()
    }

    /// The chosen picture, filling the stream's shape. Drawn once.
    private func wallpaper(_ w: Int, _ h: Int) -> CVPixelBuffer? {
        guard let picture else { return nil }
        if let wall, wall.key == picture.key { return wall.buffer }
        let b = filled(w, h, picture.image)
        if let b { wall = (picture.key, b) }
        return b
    }
    /// The picture behind the person in the webcam's.
    private func roomPicture() -> CVPixelBuffer? {
        guard let room else { return nil }
        if let roomWall, roomWall.key == room.key { return roomWall.buffer }
        let b = filled(1280, 720, room.image)
        if let b { roomWall = (room.key, b) }
        return b
    }
    private func filled(_ w: Int, _ h: Int, _ image: CGImage) -> CVPixelBuffer? {
        drawn(w, h) { c in
            c.interpolationQuality = .high
            let iw = CGFloat(image.width), ih = CGFloat(image.height), k = max(CGFloat(w) / iw, CGFloat(h) / ih)
            c.draw(image, in: CGRect(x: (CGFloat(w) - iw * k) / 2, y: (CGFloat(h) - ih * k) / 2, width: iw * k, height: ih * k))
        }
    }

    /// Moving bars and a white square on every whole second, for the command line tools and tests.
    func testCard(_ w: Int, _ h: Int, at time: Double) -> CVPixelBuffer? {
        drawn(w, h) { c in
            c.setFillColor(CGColor(srgbRed: 0.09, green: 0.09, blue: 0.1, alpha: 1))
            c.fill(CGRect(x: 0, y: 0, width: w, height: h))
            for i in 0..<12 {
                let x = (Double(i) / 12 + time * 0.1).truncatingRemainder(dividingBy: 1) * Double(w)
                c.setFillColor(CGColor(srgbRed: Double(i) / 12, green: 0.35, blue: 1 - Double(i) / 12, alpha: 1))
                c.fill(CGRect(x: x, y: Double(h) * 0.6, width: Double(w) / 24, height: Double(h) * 0.3))
            }
            if time - time.rounded(.down) < 0.1 { c.setFillColor(.white); c.fill(CGRect(x: 0, y: 0, width: Double(w), height: Double(h) / 2)) }
        }
    }

    /// A still map for checking where things land: red grows to the right and green downwards, so any
    /// output pixel tells which point of the source it shows.
    func testMap(_ w: Int, _ h: Int) -> CVPixelBuffer? {
        let b = drawn(w, h) { _ in }
        guard let b else { return nil }
        CVPixelBufferLockBaseAddress(b, [])
        defer { CVPixelBufferUnlockBaseAddress(b, []) }
        let row = CVPixelBufferGetBytesPerRow(b), p = CVPixelBufferGetBaseAddress(b)!.assumingMemoryBound(to: UInt8.self)
        for y in 0..<h { for x in 0..<w {
            let q = p + y * row + x * 4
            q[0] = 40; q[1] = UInt8(30 + y * 200 / h); q[2] = UInt8(30 + x * 200 / w); q[3] = 255
        } }
        return b
    }
}
