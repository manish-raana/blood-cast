import Accelerate
import AVFoundation
import CBloodCast

let soundRate = 48000.0

/// Two seconds of stereo sound addressed by absolute sample number, so sources that arrive at
/// different times still land where they belong.
final class SoundRing {
    private let cap = 96000
    private var data: [Float]
    private var next: Int64 = -1
    init() { data = [Float](repeating: 0, count: cap * 2) }
    func clear() { next = -1; vDSP_vclr(&data, 1, vDSP_Length(data.count)) }
    func write(at when: Int64, _ frames: Int, _ sample: (Int) -> (Float, Float)) {
        guard frames > 0, frames < cap, when >= 0 else { return }
        // Devices jitter by a few samples; only a real gap moves the write position.
        if next < 0 { next = when } else if abs(when - next) > 960 {
            if when > next { for p in next..<min(when, next + Int64(cap)) { put(p, 0, 0) } }
            next = when
        }
        for i in 0..<frames { let (l, r) = sample(i); put(next + Int64(i), l, r) }
        next += Int64(frames)
    }
    private func put(_ p: Int64, _ l: Float, _ r: Float) { let i = Int(p % Int64(cap)) * 2; data[i] = l; data[i + 1] = r }
    func add(to l: UnsafeMutablePointer<Float>, _ r: UnsafeMutablePointer<Float>, at pos: Int64, _ frames: Int) {
        guard next >= 0 else { return }
        for i in 0..<frames {
            let p = pos + Int64(i)
            if p >= next || p < next - Int64(cap) { continue }
            let k = Int(p % Int64(cap)) * 2
            l[i] += data[k]; r[i] += data[k + 1]
        }
    }
}

/// Microphone capture, the mix with the computer's sound, the level meter and AAC-LC encoding.
final class Sound: NSObject, AVCaptureAudioDataOutputSampleBufferDelegate, @unchecked Sendable {
    let queue = DispatchQueue(label: "bloodcast.sound", qos: .userInteractive)
    var onState: ((Int32) -> Void)?
    var onLevel: ((Float) -> Void)?
    /// A packet, when it is heard, and the encoder's description of itself for files.
    var onPacket: ((AVAudioCompressedBuffer, Double, Data?) -> Void)?

    private let control = DispatchQueue(label: "bloodcast.mic")
    private var session: AVCaptureSession?   // control only
    private var id = ""                      // control only
    private var clock: CMClock?              // queue only from here
    private let mic = SoundRing(), computer = SoundRing()
    private var muted = false, quiet = false, testing = false
    private var peak: Float = 0, shown: Float = 0
    private var timer: DispatchSourceTimer?
    private var encoder: AVAudioConverter?
    private var position: Int64 = 0, packets: Int64 = 0, begin: Double = 0
    private static let format = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: soundRate, channels: 2, interleaved: false)!
    private var watchers: [NSObjectProtocol] = []

    override init() {
        super.init()
        watchers.append(NotificationCenter.default.addObserver(forName: AVCaptureDevice.wasDisconnectedNotification, object: nil, queue: nil) { [weak self] n in
            guard let self, let d = n.object as? AVCaptureDevice else { return }
            let gone = d.uniqueID
            self.control.async { if !self.id.isEmpty && gone == self.id { self.close(); self.onState?(3) } }
        })
    }

    // MARK: Microphone

    func setMic(_ want: String) { control.async { self.apply(want) } }
    func setMuted(_ on: Bool) { queue.async { self.muted = on; self.mic.clear() } }
    /// Leaves the computer's sound out, for privacy mode.
    func setQuiet(_ on: Bool) { queue.async { self.quiet = on; self.computer.clear() } }
    func setTesting(_ on: Bool) { queue.async { self.testing = on } }

    private func apply(_ want: String) {
        close()
        id = want
        guard !want.isEmpty else { onState?(0); return }
        onState?(1)
        guard AVCaptureDevice.authorizationStatus(for: .audio) == .authorized else { onState?(5); return }
        guard let d = AVCaptureDevice(uniqueID: want) else { onState?(3); return }
        let s = AVCaptureSession()
        guard let input = try? AVCaptureDeviceInput(device: d), s.canAddInput(input) else { onState?(4); return }
        s.addInput(input)
        let out = AVCaptureAudioDataOutput()
        out.audioSettings = [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: soundRate, AVLinearPCMBitDepthKey: 32, AVLinearPCMIsFloatKey: true, AVLinearPCMIsNonInterleaved: false, AVLinearPCMIsBigEndianKey: false]
        out.setSampleBufferDelegate(self, queue: queue)
        guard s.canAddOutput(out) else { onState?(4); return }
        s.addOutput(out)
        s.startRunning()
        session = s
        let c = s.synchronizationClock
        queue.async { self.clock = c; self.mic.clear(); self.meter(true) }
        onState?(s.isRunning ? 2 : 4)
    }

    private func close() {
        guard let s = session else { return }
        for o in s.outputs { (o as? AVCaptureAudioDataOutput)?.setSampleBufferDelegate(nil, queue: nil) }
        s.stopRunning()
        session = nil
        queue.async { self.mic.clear(); self.peak = 0; self.shown = 0; self.onLevel?(0); self.meter(false) }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput s: CMSampleBuffer, from connection: AVCaptureConnection) {
        var t = s.presentationTimeStamp
        if let clock { t = CMSyncConvertTime(t, from: clock, to: CMClockGetHostTimeClock()) }
        guard !muted else { return }
        read(s) { frames, sample in
            for i in 0..<frames { let (l, r) = sample(i); peak = max(peak, abs(l), abs(r)) }
            mic.write(at: Int64(t.seconds * soundRate), frames, sample)
        }
    }

    /// Sound from ScreenCaptureKit, already on the host clock.
    func addComputer(_ s: CMSampleBuffer) {
        guard !quiet else { return }
        read(s) { frames, sample in computer.write(at: Int64(s.presentationTimeStamp.seconds * soundRate), frames, sample) }
    }

    private func read(_ s: CMSampleBuffer, _ body: (Int, (Int) -> (Float, Float)) -> Void) {
        guard let d = s.formatDescription?.audioStreamBasicDescription, d.mFormatFlags & kAudioFormatFlagIsFloat != 0, d.mBitsPerChannel == 32 else { return }
        let split = d.mFormatFlags & kAudioFormatFlagIsNonInterleaved != 0
        let channels = Int(d.mChannelsPerFrame)
        try? s.withAudioBufferList { list, _ in
            guard let first = list.first?.mData?.assumingMemoryBound(to: Float.self) else { return }
            if split {
                let second = list.count == 2 ? list[1].mData!.assumingMemoryBound(to: Float.self) : first
                body(s.numSamples) { (first[$0], second[$0]) }
            } else {
                // One channel, or a microphone array: use its first channel on both sides.
                let right = channels == 2 ? 1 : 0
                body(s.numSamples) { (first[$0 * channels], first[$0 * channels + right]) }
            }
        }
    }

    // MARK: Mixing and encoding

    private static func aac(_ kbps: Int) -> AVAudioConverter? {
        var d = AudioStreamBasicDescription(mSampleRate: soundRate, mFormatID: kAudioFormatMPEG4AAC, mFormatFlags: UInt32(MPEG4ObjectID.AAC_LC.rawValue), mBytesPerPacket: 0, mFramesPerPacket: 1024, mBytesPerFrame: 0, mChannelsPerFrame: 2, mBitsPerChannel: 0, mReserved: 0)
        guard let out = AVAudioFormat(streamDescription: &d), let e = AVAudioConverter(from: format, to: out) else { return nil }
        e.bitRate = kbps * 1000
        return e
    }
    /// One packet of silence, which can be sent any number of times: packets of AAC-LC don't refer
    /// to each other.
    static func silence(kbps: Int) -> AVAudioCompressedBuffer? {
        guard let e = aac(kbps), let pcm = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: 1024), let ch = pcm.floatChannelData else { return nil }
        pcm.frameLength = 1024
        vDSP_vclr(ch[0], 1, 1024); vDSP_vclr(ch[1], 1, 1024)
        var made: AVAudioCompressedBuffer?
        // The first few are the encoder settling in.
        for _ in 0..<8 { take(pcm, e) { made = $0 } }
        return made
    }
    private static func take(_ pcm: AVAudioPCMBuffer, _ encoder: AVAudioConverter, _ each: (AVAudioCompressedBuffer) -> Void) {
        var given = false
        while true {
            let packet = AVAudioCompressedBuffer(format: encoder.outputFormat, packetCapacity: 1, maximumPacketSize: max(encoder.maximumOutputPacketSize, 1024))
            var err: NSError?
            let r = encoder.convert(to: packet, error: &err) { _, status in
                if given { status.pointee = .noDataNow; return nil }
                given = true; status.pointee = .haveData
                return pcm
            }
            guard r == .haveData, packet.packetCount > 0 else { return }
            each(packet)
        }
    }

    /// Starts AAC packets whose first one is heard exactly at `time`, the first video frame's time.
    func start(at time: Double, kbps: Int) {
        queue.async {
            guard let e = Self.aac(kbps) else { return }
            self.encoder = e
            self.begin = time
            self.packets = 0
            // Apple's encoder puts 2112 samples of its own before the first real one. Reading this
            // much earlier makes packet 2 fall exactly on `time`; `encode` drops the two before it.
            self.position = Int64((time * soundRate).rounded()) + 64
            self.meter(true)
        }
    }
    func stop() { queue.async { self.encoder = nil; self.meter(false) } }

    private func meter(_ on: Bool) {
        if on, timer == nil {
            let t = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
            t.schedule(deadline: .now(), repeating: .milliseconds(20), leeway: .milliseconds(4))
            t.setEventHandler { [weak self] in self?.turn() }
            t.resume()
            timer = t
        } else if !on, encoder == nil, clock == nil || session == nil { timer?.cancel(); timer = nil }
    }

    private func turn() {
        // A meter that rises at once and falls smoothly, on a scale from -50 dB to 0.
        let db = 20 * log10(max(peak, 0.00001))
        let now = min(max((db + 50) / 50, 0), 1)
        peak = 0
        let next = max(now, shown * 0.86)
        if abs(next - shown) > 0.004 || (next < 0.01 && shown != 0) { shown = next < 0.01 ? 0 : next; onLevel?(shown) }
        // Wait a tenth of a second so slower sources have arrived.
        guard encoder != nil else { return }
        let ready = Int64((hostNow() - 0.1) * soundRate)
        while position + 1024 <= ready { encode() }
    }

    private func encode() {
        guard let encoder, let pcm = AVAudioPCMBuffer(pcmFormat: Self.format, frameCapacity: 1024), let ch = pcm.floatChannelData else { return }
        pcm.frameLength = 1024
        vDSP_vclr(ch[0], 1, 1024); vDSP_vclr(ch[1], 1, 1024)
        if !muted { mic.add(to: ch[0], ch[1], at: position, 1024) }
        if !quiet { computer.add(to: ch[0], ch[1], at: position, 1024) }
        // The test tone counts as the computer's sound.
        if testing, !quiet {
            for i in 0..<1024 {
                let s = Double(position + Int64(i)) / soundRate
                if s - s.rounded(.down) < 0.1 { let v = Float(sin(s * 2 * .pi * 1000) * 0.5); ch[0][i] += v; ch[1][i] += v }
            }
        }
        var lo: Float = -1, hi: Float = 1
        vDSP_vclip(ch[0], 1, &lo, &hi, ch[0], 1, 1024); vDSP_vclip(ch[1], 1, &lo, &hi, ch[1], 1, 1024)
        position += 1024
        Self.take(pcm, encoder) { packet in
            defer { packets += 1 }
            if packets >= 2 { onPacket?(packet, begin + Double((packets - 2) * 1024) / soundRate, encoder.magicCookie) }
        }
    }
}
