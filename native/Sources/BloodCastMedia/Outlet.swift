import AVFoundation
import CBloodCast

/// One destination: its connection, and which of the shared packets go to it.
///
/// Everything is encoded once. Each outlet begins with the first whole picture after its connection is
/// up, and skips to a later one when its own network can't keep up, so a slow or lost destination
/// changes nothing for the others.
final class Outlet: @unchecked Sendable {
    private struct State {
        var link = BcLink(), ready = false, from: Double?, skipping = false
        /// A second and a half of video. More than that waiting means the network can't keep up.
        var most = 0
    }
    private let publisher = Publisher()
    private let state = Locked(State())

    /// (outlet, attempt, link state, link error), on any queue.
    var onState: ((Outlet, UInt32, Int32, Int32) -> Void)?

    init() { publisher.onState = { [weak self] n, st, why in if let self { self.onState?(self, n, st, why) } } }

    /// The connection is up and takes packets.
    var isOpen: Bool { state.now.ready }
    /// Connecting or connected.
    var isOn: Bool { (1...2).contains(state.now.link.state) }

    var link: BcLink {
        var l = state.now.link
        guard l.state == 2 else { return l }
        let r = publisher.report
        l.bytes_out = r.bytes
        l.queue_bytes = UInt64(r.queued)
        l.bitrate_kbps = UInt32(r.perSecond * 8 / 1000)
        l.stalled_ms = r.queued > 0 ? UInt32(max(hostNow() - r.progress, 0) * 1000) : 0
        return l
    }

    func start(_ job: Publisher.Job) -> UInt32 {
        state.with { $0 = State() }
        let n = publisher.start(job)
        state.with { s in
            s.link.state = 1; s.link.attempt = n
            s.most = job.videoKbps * 1000 / 8 * 3 / 2
        }
        return n
    }
    func stop() {
        state.with { s in s.ready = false; s.link.state = 0; s.link.error = 0 }
        publisher.stop()
    }
    func wait(_ ms: Int) { publisher.wait(ms) }

    /// Whether news about attempt `n` still matters.
    func isCurrent(_ n: UInt32) -> Bool { let l = state.now.link; return l.attempt == n && l.state != 0 }
    func open() { state.with { s in s.ready = true; s.from = nil; s.skipping = false; s.link.state = 2 } }
    func fail(_ why: Int32) { state.with { s in s.ready = false; s.link.state = 3; s.link.error = why } }

    /// Too much is waiting to be sent.
    var isBehind: Bool { publisher.report.queued > state.now.most }
    func countDrop() { state.with { $0.link.frames_dropped += 1 } }

    /// With `whole` the engine itself has seen to it that this outlet can keep up, so nothing is skipped.
    func video(_ s: CMSampleBuffer, key: Bool, at time: Double, whole: Bool) {
        let queued = whole ? 0 : publisher.report.queued
        state.with { o in
            guard o.ready else { return }
            if o.from == nil { guard key else { return }; o.from = time }
            if o.skipping, key, queued < o.most / 3 { o.skipping = false } else if queued > o.most { o.skipping = true }
            guard !o.skipping else { o.link.frames_dropped += 1; return }
            publisher.send(.video(s), bytes: s.totalSampleSize)
            o.link.frames_sent += 1
        }
    }
    func sound(_ b: AVAudioCompressedBuffer, at time: Double) {
        state.with { o in
            guard o.ready, let from = o.from, time >= from - 0.0005 else { return }
            publisher.send(.sound(b, time), bytes: Int(b.byteLength))
        }
    }
}
