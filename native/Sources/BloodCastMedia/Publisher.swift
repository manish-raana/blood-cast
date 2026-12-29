import AVFoundation
import CBloodCast
import Combine
import HaishinKit
import Logboard
import Network
import RTMPHaishinKit

/// One destination's RTMP or RTMPS connection, one attempt at a time, over HaishinKit.
///
/// HaishinKit only carries packets that are already compressed. Whether to try again is decided in
/// Blood. The stream key lives in the attempt's task and nowhere else.
final class Publisher: @unchecked Sendable {
    enum Packet { case video(CMSampleBuffer), sound(AVAudioCompressedBuffer, Double) }
    struct Job: Sendable { let url: String, key: String, w: Int, h: Int, fps: Int, videoKbps: Int, soundKbps: Int }
    struct Report { var bytes: UInt64 = 0, queued = 0, perSecond = 0, at = 0.0, since = 0, progress = 0.0 }

    /// (attempt, link state, link error)
    var onState: ((UInt32, Int32, Int32) -> Void)?

    private struct Live { var attempt: UInt32 = 0, task: Task<Void, Never>?, out: AsyncStream<Carry<Packet>>.Continuation?, report = Report() }
    private let live = Locked(Live())
    private let closing = Locked<[UInt32: Task<Void, Never>]>([:])

    init() {
        // The transport's own log can contain command arguments, so it stays off.
        for id in ["com.haishinkit.HaishinKit", "com.haishinkit.RTMPHaishinKit", kRTMPHaishinKitIdentifier] { LBLogger.with(id).level = .error }
        LBLogger.with(kRTMPHaishinKitIdentifier).appender = Silent()
    }

    func start(_ job: Job) -> UInt32 {
        stop()
        let n = live.with { l in l.attempt += 1; l.report = Report(); return l.attempt }
        let task = Task { await self.run(job, n) }
        live.with { l in if l.attempt == n { l.task = task } }
        return n
    }

    func stop() {
        let (n, task) = live.with { l in
            let r = (l.attempt, l.task)
            l.out?.finish(); l.out = nil; l.task = nil; l.report = Report()
            l.attempt += 1
            return r
        }
        guard let task else { return }
        task.cancel()
        closing.with { $0[n] = task }
        Task { await task.value; closing.with { _ = $0.removeValue(forKey: n) } }
    }

    /// Lets connections that are saying goodbye finish.
    func wait(_ ms: Int) {
        let tasks = Array(closing.now.values)
        guard !tasks.isEmpty else { return }
        let done = DispatchSemaphore(value: 0)
        Task.detached { for t in tasks { await t.value }; done.signal() }
        _ = done.wait(timeout: .now() + .milliseconds(ms))
    }

    func send(_ p: Packet, bytes: Int) {
        live.with { l in l.report.since += bytes; l.out?.yield(Carry(p)) }
    }

    /// Bytes waiting now: the last measurement, plus what was added, less what has probably left since.
    var report: Report {
        var r = live.now.report
        let gone = Int(Double(r.perSecond) * max(hostNow() - r.at, 0))
        r.queued = max(r.queued + r.since - gone, 0)
        return r
    }

    private func current(_ n: UInt32) -> Bool { live.now.attempt == n }

    private func run(_ job: Job, _ n: UInt32) async {
        guard let u = URL(string: job.url), let scheme = u.scheme, ["rtmp", "rtmps"].contains(scheme), u.host != nil else { onState?(n, 3, 7); return }
        onState?(n, 1, 0)
        let link = RTMPConnection(requestTimeout: 5000)
        // Given the name, HaishinKit would wait for answers to `releaseStream` and `FCPublish`, and
        // many servers never send them. `nameKey` sends them instead, without waiting.
        let stream = RTMPStream(connection: link)
        let naming = await link.nameKey(job.key)
        defer { naming.cancel() }
        await stream.setBitRateStrategy(Meter { [weak self] r in self?.measured(n, r) })
        let ended = await link.status
        do {
            try await withTaskCancellationHandler {
                _ = try await link.connect(job.url)
                try Task.checkCancellation()
                _ = try await stream.publish(job.key, type: .live, metadata: { _ in
                    ["duration": 0, "width": Double(job.w), "height": Double(job.h), "framerate": Double(job.fps), "videocodecid": 7, "videodatarate": Double(job.videoKbps),
                     "audiocodecid": 10, "audiodatarate": Double(job.soundKbps), "audiosamplerate": soundRate, "audiosamplesize": 16, "stereo": true, "encoder": "BloodCast"]
                })
            } onCancel: { Task { try? await link.close() } }
        } catch {
            try? await link.close()
            if current(n) { onState?(n, 3, Self.reason(error)) }
            return
        }
        let (packets, out) = AsyncStream<Carry<Packet>>.makeStream(bufferingPolicy: .unbounded)
        let ours = live.with { l in
            guard l.attempt == n else { return false }
            l.out = out; l.report = Report(at: hostNow(), progress: hostNow())
            return true
        }
        guard ours, !Task.isCancelled else { out.finish(); try? await link.close(); return }
        onState?(n, 2, 0)
        await withTaskGroup(of: Void.self) { g in
            g.addTask {
                // One consumer keeps packets in the order they were made.
                for await p in packets {
                    switch p.value {
                    case .video(let s): await stream.append(s)
                    case .sound(let b, let t): await stream.append(b, when: AVAudioTime(hostTime: AVAudioTime.hostTime(forSeconds: t)))
                    }
                }
            }
            g.addTask { [weak self] in
                for await s in ended {
                    if ["NetConnection.Connect.Closed", "NetConnection.Connect.Failed", "NetConnection.Connect.AppShutdown", "NetConnection.Connect.IdleTimeOut"].contains(s.code) { break }
                    if Task.isCancelled { return }
                }
                guard let self, !Task.isCancelled, self.current(n) else { return }
                self.live.with { l in if l.attempt == n { l.out?.finish(); l.out = nil } }
                self.onState?(n, 3, 4)
            }
            // Either side ending ends the attempt.
            await g.next()
            g.cancelAll()
            out.finish()
            Task { _ = try? await link.call("FCUnpublish", arguments: job.key) }
            try? await link.close()
        }
    }

    private func measured(_ n: UInt32, _ r: NetworkMonitorReport) {
        let dead = live.with { l -> Bool in
            guard l.attempt == n, l.out != nil else { return false }
            let now = hostNow()
            // A closed socket drops what it is given: nothing leaves and the queue doesn't grow.
            // HaishinKit itself only reports the end after waiting for a farewell that can't come.
            let dead = r.currentBytesOutPerSecond == 0 && l.report.since > 4096 && r.currentQueueBytesOut <= l.report.queued && l.report.bytes > 0
            if r.currentBytesOutPerSecond > 0 || r.currentQueueBytesOut == 0 { l.report.progress = now }
            l.report.bytes = UInt64(max(r.totalBytesOut, 0))
            l.report.queued = r.currentQueueBytesOut
            l.report.perSecond = max(r.currentBytesOutPerSecond, 0)
            l.report.at = now
            l.report.since = 0
            if dead { l.out?.finish(); l.out = nil }
            return dead
        }
        if dead { onState?(n, 3, 4) }
    }

    private static func reason(_ e: any Error) -> Int32 {
        if case RTMPConnection.Error.socketErrorOccurred(let inner) = e {
            if let nw = inner as? NWError, case .tls = nw { return 6 }
            return 1
        }
        switch e {
        case RTMPConnection.Error.connectionTimedOut: return 2
        case RTMPConnection.Error.requestTimedOut: return 2
        // Connected, but no answer to `publish`. X does this when it doesn't know the key.
        case RTMPStream.Error.requestTimedOut: return 8
        case RTMPConnection.Error.requestFailed, RTMPStream.Error.requestFailed: return 3
        case RTMPConnection.Error.unsupportedCommand: return 7
        default: return 1
        }
    }
}

private extension RTMPConnection {
    /// Names the stream key as soon as the server has taken the connection.
    ///
    /// The key has to come before `createStream`, which HaishinKit sends by itself right after connecting:
    /// X never answers `publish` otherwise. The closure and its tasks run on this actor. They are in its
    /// queue before `connect` can go on, so the two requests leave first, and in this order.
    func nameKey(_ key: String) -> AnyCancellable {
        $connected.first { $0 }.sink { _ in
            for ask in ["releaseStream", "FCPublish"] { Task { _ = try? await self.call(ask, arguments: key) } }
        }
    }
}

/// HaishinKit reports its queue and throughput through this hook once a second. BloodCast keeps its
/// bitrate constant, so nothing is adjusted here.
private actor Meter: StreamBitRateStrategy {
    let mamimumVideoBitRate = 0, mamimumAudioBitRate = 0
    private let tell: @Sendable (NetworkMonitorReport) -> Void
    init(_ tell: @escaping @Sendable (NetworkMonitorReport) -> Void) { self.tell = tell }
    func adjustBitrate(_ event: NetworkMonitorEvent, stream: some StreamConvertible) async {
        switch event {
        case .status(let r), .publishInsufficientBWOccured(let r): tell(r)
        case .reset: break
        }
    }
}

private final class Silent: LBLoggerAppender {
    func append(_ logboard: LBLogger, level: LBLogger.Level, message: [Any], file: StaticString, function: StaticString, line: Int) {}
    func append(_ logboard: LBLogger, level: LBLogger.Level, format: String, arguments: any CVarArg, file: StaticString, function: StaticString, line: Int) {}
}
