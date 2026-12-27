import AVFoundation

/// Holds a stream back for a few seconds, so that what is in here can still be thrown away.
///
/// Only compressed packets wait here: five seconds at 9 Mbps are under 6 MB. They keep the times at
/// which they were captured and just leave later. Discarded time is filled with the privacy card and
/// with silence of the same length, on the same beat, so a player never sees a gap.
///
/// One line serves one connection. When that ends, whatever is still in here is gone.
final class DelayLine: @unchecked Sendable {
    private struct Picture { let time: Double, sample: CMSampleBuffer, key: Bool }
    /// The pictures that replace discarded ones: when each is due, how many were asked of the
    /// encoder, how many came back, and whether a keyframe got lost on the way.
    private struct Fill { let times: [Double]; var asked = 0, back = 0, lost = false }

    private let queue = DispatchQueue(label: "bloodcast.delay", qos: .userInteractive)
    private let delay: Double, step: Double, fps: Int, most: Int, silence: AVAudioCompressedBuffer
    private let beat = 1024 / soundRate
    private let publisher: Publisher
    private let count: (_ sent: Int, _ dropped: Int) -> Void

    /// Counts the discards. A packet that was begun before the newest one isn't let in. It changes
    /// only inside `discard`, on the engine's queue, where it is also read.
    private(set) var mark = 0

    // Everything below belongs to `queue`.
    private var timer: DispatchSourceTimer?
    private var pictures: [Picture] = [], covers: [Picture] = [], sounds: [(time: Double, packet: AVAudioCompressedBuffer)] = []
    /// The time of the stream's first picture, and of the last picture and sound that have left.
    private var begin: Double?, lastPicture: Double?, lastSound: Double?
    /// After a discard: no picture has come in yet, no sound has, and older sound isn't let in.
    private var waiting = false, quiet = true, soundFrom = -Double.infinity
    private var fill: Fill?, card: CVPixelBuffer?
    private var cover: VideoEncoder?, covered: Int64 = 0
    private var skipping = false

    init?(delay: Double, fps: Int, videoKbps: Int, soundKbps: Int, publisher: Publisher, count: @escaping (_ sent: Int, _ dropped: Int) -> Void) {
        guard let s = Sound.silence(kbps: soundKbps) else { return nil }
        silence = s
        self.delay = delay; self.fps = fps; step = 1 / Double(fps)
        // A second and a half of video, as without a delay.
        most = videoKbps * 1000 / 8 * 3 / 2
        self.publisher = publisher; self.count = count
        let t = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
        t.schedule(deadline: .now(), repeating: .milliseconds(10), leeway: .milliseconds(2))
        t.setEventHandler { [weak self] in self?.turn() }
        t.resume()
        timer = t
    }

    /// Hands over the encoder for the privacy card. It has been through its first picture already.
    func ready(_ e: VideoEncoder) { queue.async { if self.timer != nil { self.cover = e } } }

    /// Discards everything that waits here.
    func stop() {
        queue.sync {
            timer?.cancel(); timer = nil
            pictures = []; covers = []; sounds = []; fill = nil; card = nil; cover = nil
        }
    }

    /// Discards everything that hasn't left yet. When this returns, none of it can leave any more.
    /// `card` takes its place until the next keyframe that is begun after this.
    func discard(_ card: CVPixelBuffer?) {
        queue.sync {
            mark += 1
            pictures = []; covers = []; sounds = []; fill = nil
            waiting = begin != nil
            quiet = true
            // A packet of sound reaches 21 ms to either side, and devices are up to 20 ms off.
            soundFrom = hostNow() + 0.1
            self.card = card
        }
    }

    func add(_ s: CMSampleBuffer, at time: Double, mark m: Int) {
        queue.async {
            guard self.timer != nil, m == self.mark else { return }
            let key = s.isKey
            if self.begin == nil {
                guard key else { return }
                self.begin = time
            } else if self.waiting {
                guard key, time > self.lastPicture ?? -.infinity else { return }
                self.waiting = false
                var t = self.lastPicture.map { $0 + self.step } ?? self.begin!, times: [Double] = []
                while t < time - self.step / 2 { times.append(t); t += self.step }
                self.fill = times.isEmpty ? nil : Fill(times: times)
            }
            self.pictures.append(Picture(time: time, sample: s, key: key))
        }
    }

    func add(_ b: AVAudioCompressedBuffer, at time: Double) {
        queue.async {
            guard self.timer != nil, let begin = self.begin, time >= begin - 0.0005, time >= self.soundFrom else { return }
            if self.quiet {
                self.quiet = false
                // Backwards from here to the last packet that left, or to the first picture.
                let gap = self.lastSound.map { Int(((time - $0) / self.beat).rounded()) - 1 } ?? Int(((time - begin + 0.0005) / self.beat).rounded(.down))
                for k in stride(from: gap, to: 0, by: -1) { self.sounds.append((time - Double(k) * self.beat, self.silence)) }
            }
            self.sounds.append((time, b))
        }
    }

    // MARK: Leaving

    private func turn() {
        guard timer != nil else { return }
        let due = hostNow() - delay
        draw(due)
        while true {
            let p = next(due), s = sounds.first.flatMap { $0.time <= due ? $0 : nil }
            if let p, p.time <= s?.time ?? .infinity { send(p) }
            else if let s {
                sounds.removeFirst()
                lastSound = s.time
                publisher.send(.sound(s.packet, s.time), bytes: Int(s.packet.byteLength))
            } else { return }
        }
    }

    private func next(_ due: Double) -> Picture? {
        if fill != nil {
            if let p = covers.first { return p.time <= due ? p : nil }
            // The cards are late. An encoder that has stopped answering must not hold up the stream.
            guard let p = pictures.first, p.time <= due - 1 else { return nil }
            fill = nil
        }
        return pictures.first.flatMap { $0.time <= due ? $0 : nil }
    }

    private func send(_ p: Picture) {
        if fill != nil { covers.removeFirst() } else { pictures.removeFirst() }
        if let f = fill, f.back == f.times.count, covers.isEmpty { fill = nil }
        lastPicture = p.time
        // A network that can't keep up skips to a later keyframe, so what arrives can be decoded.
        let queued = publisher.report.queued
        if skipping, p.key, queued < most / 3 { skipping = false } else if queued > most { skipping = true }
        guard !skipping, let s = p.sample.retimed(CMTime(seconds: p.time, preferredTimescale: 90000)) else { count(0, 1); return }
        publisher.send(.video(s), bytes: s.totalSampleSize)
        count(1, 0)
    }

    // MARK: Filling

    /// Asks for the cards that are due soon. The first one goes through the encoder alone, like
    /// every first picture (see `Engine.alone`).
    private func draw(_ due: Double) {
        guard let cover, let card else { return }
        while let f = fill, f.asked < f.times.count, f.asked - f.back < (f.back == 0 ? 1 : 4), f.times[f.asked] <= due + 0.25 {
            let time = f.times[f.asked], m = mark, key = f.asked == 0 || f.lost
            fill?.asked += 1; fill?.lost = false
            // This encoder counts for itself, because discarding twice can ask for the same time again.
            covered += 1
            cover.encode(card, at: CMTime(value: covered, timescale: CMTimeScale(fps)), length: CMTime(value: 1, timescale: CMTimeScale(fps)), key: key) { [weak self] s in
                self?.queue.async { self?.drawn(s, time, key, m) }
            }
        }
    }

    private func drawn(_ s: CMSampleBuffer?, _ time: Double, _ key: Bool, _ m: Int) {
        guard m == mark, fill != nil else { return }
        fill?.back += 1
        if let s { covers.append(Picture(time: time, sample: s, key: s.isKey)) } else {
            count(0, 1)
            if key { fill?.lost = true }
            if let f = fill, f.back == f.times.count, covers.isEmpty { fill = nil }
        }
        turn()
    }
}
