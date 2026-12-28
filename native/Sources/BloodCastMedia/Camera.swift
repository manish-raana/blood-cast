import AVFoundation
import CBloodCast

/// The webcam. Pictures go to `onFrame` on the engine's queue.
final class Camera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, @unchecked Sendable {
    var onFrame: ((CVPixelBuffer) -> Void)?
    var onState: ((Int32) -> Void)?
    private let frames: DispatchQueue
    private let control = DispatchQueue(label: "bloodcast.camera")
    private var session: AVCaptureSession?
    private var id = "", turn = 0   // control only
    private var watchers: [NSObjectProtocol] = []
    private var test: DispatchSourceTimer?
    /// Whether a picture has come since the camera was started. A session can run without sending any.
    private let live = Locked(false)
    private static let patience = 8.0

    init(frames: DispatchQueue) {
        self.frames = frames
        super.init()
        watchers.append(NotificationCenter.default.addObserver(forName: AVCaptureDevice.wasDisconnectedNotification, object: nil, queue: nil) { [weak self] n in
            guard let self, let d = n.object as? AVCaptureDevice else { return }
            let gone = d.uniqueID
            self.control.async { if !self.id.isEmpty && gone == self.id { self.close(); self.onState?(3) } }
        })
        watchers.append(NotificationCenter.default.addObserver(forName: AVCaptureSession.runtimeErrorNotification, object: nil, queue: nil) { [weak self] n in
            guard let self, let s = n.object as? AVCaptureSession else { return }
            self.control.async { if s === self.session { self.close(); self.onState?(4) } }
        })
    }

    func set(_ want: String) { control.async { self.apply(want) } }

    private func apply(_ want: String) {
        close()
        id = want
        guard !want.isEmpty else { onState?(0); return }
        onState?(1)
        live.with { $0 = false }
        if want == TestCamera.id { test = TestCamera.run(on: frames) { [weak self] in self?.arrived($0) }; watch(); return }
        guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else { onState?(5); return }
        guard let d = AVCaptureDevice(uniqueID: want) else { onState?(3); return }
        let s = AVCaptureSession()
        guard let input = try? AVCaptureDeviceInput(device: d), s.canAddInput(input) else { onState?(4); return }
        s.beginConfiguration()
        s.addInput(input)
        // It may fill the whole picture.
        if let p = [AVCaptureSession.Preset.hd1920x1080, .hd1280x720].first(where: s.canSetSessionPreset) { s.sessionPreset = p }
        let out = AVCaptureVideoDataOutput()
        out.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange, kCVPixelBufferMetalCompatibilityKey as String: true]
        out.alwaysDiscardsLateVideoFrames = true
        out.setSampleBufferDelegate(self, queue: frames)
        guard s.canAddOutput(out) else { s.commitConfiguration(); onState?(4); return }
        s.addOutput(out)
        s.commitConfiguration()
        s.startRunning()
        session = s
        if s.isRunning { watch() } else { close(); onState?(4) }
    }

    /// Gives up on a camera that sends nothing: a closed lid, or another app holding on to it.
    private func watch() {
        turn += 1
        let mine = turn
        control.asyncAfter(deadline: .now() + Self.patience) { [weak self] in
            guard let self, mine == self.turn, !self.live.now else { return }
            self.close()
            self.onState?(4)
        }
    }
    private func arrived(_ b: CVPixelBuffer) {
        if live.with({ let first = !$0; $0 = true; return first }) { onState?(2) }
        onFrame?(b)
    }

    private func close() {
        turn += 1
        test?.cancel()
        test = nil
        guard let s = session else { return }
        for o in s.outputs { (o as? AVCaptureVideoDataOutput)?.setSampleBufferDelegate(nil, queue: nil) }
        s.stopRunning()
        session = nil
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput s: CMSampleBuffer, from connection: AVCaptureConnection) {
        if let b = s.imageBuffer { arrived(b) }
    }
}

/// A made-up camera for automated tests: left half red, right half blue. It is only offered when
/// BLOODCAST_TEST_CAMERA is set, so tests of the webcam need no real camera and no permission. With
/// the value "dark" it never sends a picture, and with "person" a green figure sits in front of stripes,
/// or with "lights" in front of small lamps in the dark.
enum TestCamera {
    static let id = "bloodcast-test-camera"
    /// With the path of a picture, it shows that. `scripts/face.swift` draws one with a face.
    private static let kind = ProcessInfo.processInfo.environment["BLOODCAST_TEST_CAMERA"]
    static let isOn = kind != nil

    private static func figure(_ c: CGContext) {
        c.fillEllipse(in: CGRect(x: 540, y: 280, width: 200, height: 270))
        c.fillEllipse(in: CGRect(x: 380, y: -260, width: 520, height: 520))
    }
    /// Vision only finds real people, so the figure brings its own outline.
    nonisolated(unsafe) static let outline: CVPixelBuffer? = kind != "person" && kind != "lights" ? nil : {
        var made: CVPixelBuffer?
        CVPixelBufferCreate(nil, 1280, 720, kCVPixelFormatType_OneComponent8, [kCVPixelBufferIOSurfacePropertiesKey: [:], kCVPixelBufferMetalCompatibilityKey: true] as CFDictionary, &made)
        guard let b = made else { return nil }
        CVPixelBufferLockBaseAddress(b, [])
        defer { CVPixelBufferUnlockBaseAddress(b, []) }
        guard let c = CGContext(data: CVPixelBufferGetBaseAddress(b), width: 1280, height: 720, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue) else { return nil }
        c.setFillColor(gray: 0, alpha: 1); c.fill(CGRect(x: 0, y: 0, width: 1280, height: 720))
        c.setFillColor(gray: 1, alpha: 1); figure(c)
        return b
    }()

    static func run(on queue: DispatchQueue, _ frame: @escaping (CVPixelBuffer) -> Void) -> DispatchSourceTimer {
        let picture = drawn(1280, 720) { c in
            if let kind, kind.contains("/"), let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: kind) as CFURL, nil), let i = CGImageSourceCreateImageAtIndex(src, 0, nil) {
                c.draw(i, in: CGRect(x: 0, y: 0, width: 1280, height: 720))
                return
            }
            if kind == "lights" {
                c.setFillColor(CGColor(red: 0.1, green: 0.12, blue: 0.2, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: 1280, height: 720))
                for i in 0..<4 { for j in 0..<4 {
                    c.setFillColor(j % 2 == 0 ? CGColor(red: 1, green: 1, blue: 1, alpha: 1) : CGColor(red: 1, green: 0.8, blue: 0.4, alpha: 1))
                    c.fillEllipse(in: CGRect(x: 94 + (i < 2 ? i : i + 5) * 154, y: 112 + j * 160, width: 12, height: 12))
                } }
                c.setFillColor(CGColor(red: 0, green: 1, blue: 0, alpha: 1)); figure(c)
                return
            }
            let step = kind == "person" ? 40 : 640
            for i in 0..<(1280 / step) {
                c.setFillColor(i % 2 == 0 ? CGColor(red: 1, green: 0, blue: 0, alpha: 1) : CGColor(red: 0, green: 0, blue: 1, alpha: 1))
                c.fill(CGRect(x: i * step, y: 0, width: step, height: 720))
            }
            if kind == "person" { c.setFillColor(CGColor(red: 0, green: 1, blue: 0, alpha: 1)); figure(c) }
        }
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now(), repeating: 1.0 / 30)
        t.setEventHandler { if kind != "dark", let picture { frame(picture) } }
        t.resume()
        return t
    }
}
