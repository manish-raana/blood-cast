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
        if s.canSetSessionPreset(.hd1280x720) { s.sessionPreset = .hd1280x720 }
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
/// BLOODCAST_TEST_CAMERA is set, and with the value "dark" it never sends a picture, so tests of the webcam overlay need no real camera and no permission.
enum TestCamera {
    static let id = "bloodcast-test-camera"
    static let isOn = ProcessInfo.processInfo.environment["BLOODCAST_TEST_CAMERA"] != nil

    static func run(on queue: DispatchQueue, _ frame: @escaping (CVPixelBuffer) -> Void) -> DispatchSourceTimer {
        let picture = drawn(1280, 720) { c in
            c.setFillColor(CGColor(red: 1, green: 0, blue: 0, alpha: 1)); c.fill(CGRect(x: 0, y: 0, width: 640, height: 720))
            c.setFillColor(CGColor(red: 0, green: 0, blue: 1, alpha: 1)); c.fill(CGRect(x: 640, y: 0, width: 640, height: 720))
        }
        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now(), repeating: 1.0 / 30)
        let dark = ProcessInfo.processInfo.environment["BLOODCAST_TEST_CAMERA"] == "dark"
        t.setEventHandler { if !dark, let picture { frame(picture) } }
        t.resume()
        return t
    }
}
