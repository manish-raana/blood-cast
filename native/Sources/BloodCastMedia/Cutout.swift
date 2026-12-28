import CoreMedia
import Vision

/// Finds the person in a webcam picture, so that what is behind them can be blurred or replaced.
/// Apple's Vision does it on this Mac; no picture leaves it, and nothing is recognised or kept.
final class Cutout: @unchecked Sendable {
    private let queue = DispatchQueue(label: "bloodcast.cutout", qos: .userInteractive)
    private let vision = VNSequenceRequestHandler()
    // Queue only.
    private var ask: VNGeneratePersonSegmentationRequest?
    private var fine = false
    /// How long the fine outline takes, smoothed. A Mac that is too slow for it gets the quick one.
    private var pace = 0.0
    private static let limit = 0.031

    /// Answers on another thread with a mask, white where the person is, or nil if there is none to be had.
    /// Ask for the next one only after that.
    func find(in picture: CVPixelBuffer, fine want: Bool, _ done: @escaping @Sendable (CVPixelBuffer?) -> Void) {
        let b = Carry(picture)
        queue.async {
            if let m = TestCamera.outline { return done(m) }
            done(autoreleasepool { self.look(at: b.value, want) })
        }
    }

    private func look(at b: CVPixelBuffer, _ want: Bool) -> CVPixelBuffer? {
        let fine = want && pace < Self.limit, fresh = ask == nil || fine != self.fine
        if fresh {
            let r = VNGeneratePersonSegmentationRequest()
            r.qualityLevel = fine ? .balanced : .fast
            r.outputPixelFormat = kCVPixelFormatType_OneComponent8
            ask = r
            self.fine = fine
        }
        guard let ask else { return nil }
        let began = hostNow()
        guard (try? vision.perform([ask], on: b)) != nil else { self.ask = nil; return nil }
        // The first one loads the model, which says nothing about the next.
        if fine, !fresh { pace = pace == 0 ? hostNow() - began : pace * 0.95 + (hostNow() - began) * 0.05 }
        return ask.results?.first?.pixelBuffer
    }
}
