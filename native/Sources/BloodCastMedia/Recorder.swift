import AVFoundation
import CBloodCast

/// Writes the packets that the stream uses to a movie file. Nothing is encoded a second time.
final class Recorder: @unchecked Sendable {
    let url: URL
    /// 1 recording, 2 saved, 3 failed.
    var onState: ((Int32) -> Void)?

    private let queue = DispatchQueue(label: "bloodcast.recorder", qos: .userInitiated)
    private let writer: AVAssetWriter
    private var video: AVAssetWriterInput?, sound: AVAssetWriterInput?
    private var pictures: [CMSampleBuffer] = [], sounds: [CMSampleBuffer] = []
    private var soundFormat: CMAudioFormatDescription?
    private var begin = 0.0, over = false
    private let written = Locked<Double>(0)
    private let notes: Notes?
    /// Seconds recorded so far.
    var seconds: Double { written.now }

    init(_ url: URL, notes: Notes?) throws {
        self.url = url; self.notes = notes
        writer = try AVAssetWriter(outputURL: url, fileType: url.pathExtension.lowercased() == "mov" ? .mov : .mp4)
        // Written in pieces, so a crash or a full disk loses a few seconds and not the recording.
        writer.movieFragmentInterval = CMTime(seconds: 5, preferredTimescale: 600)
        writer.initialMovieFragmentInterval = CMTime(seconds: 2, preferredTimescale: 600)
    }

    /// Fills in the folder and the name where `path` leaves them out.
    static func name(_ path: String) -> URL {
        let u = URL(fileURLWithPath: path.hasPrefix("/") ? path : "/" + path), kind = u.lastPathComponent
        guard kind == ".mp4" || kind == ".mov" else { return u }
        var folder = u.deletingLastPathComponent()
        if folder.path == "/" { folder = (FileManager.default.urls(for: .moviesDirectory, in: .userDomainMask).first ?? FileManager.default.homeDirectoryForCurrentUser).appendingPathComponent("BloodCast") }
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd 'at' HH.mm.ss"
        let base = "BloodCast " + f.string(from: Date())
        var out = folder.appendingPathComponent(base + kind), n = 2
        while FileManager.default.fileExists(atPath: out.path) { out = folder.appendingPathComponent("\(base) \(n)\(kind)"); n += 1 }
        return out
    }

    func add(_ s: CMSampleBuffer) { queue.async { self.take(s) } }
    func add(_ b: AVAudioCompressedBuffer, at t: Double, cookie: Data?) { queue.async { self.take(b, t, cookie) } }
    /// Where things are in this picture. While the screen is hidden nothing about it is written down.
    func note(_ f: motion_Frame, _ i: motion_Input, layout: Int32, hidden: Bool, at t: Double) { if let notes { queue.async { if self.begin > 0, !self.over { notes.add(f, i, layout, hidden, at: t - self.begin) } } } }
    func mark(at t: Double) { queue.async { if self.begin > 0 { self.notes?.mark(at: t - self.begin) } } }

    private func take(_ s: CMSampleBuffer) {
        guard !over else { return }
        if pictures.isEmpty, video == nil, !s.isKey { return }
        pictures.append(s)
        open(); flush()
    }

    private func take(_ b: AVAudioCompressedBuffer, _ t: Double, _ cookie: Data?) {
        guard !over, b.packetCount > 0, let about = b.packetDescriptions else { return }
        if soundFormat == nil {
            var d = b.format.streamDescription.pointee
            let c = cookie ?? Data()
            c.withUnsafeBytes { p in _ = CMAudioFormatDescriptionCreate(allocator: nil, asbd: &d, layoutSize: 0, layout: nil, magicCookieSize: p.count, magicCookie: p.count > 0 ? p.baseAddress : nil, extensions: nil, formatDescriptionOut: &soundFormat) }
        }
        guard let soundFormat else { return }
        let n = Int(b.byteLength)
        var block: CMBlockBuffer?, s: CMSampleBuffer?
        guard CMBlockBufferCreateWithMemoryBlock(allocator: nil, memoryBlock: nil, blockLength: n, blockAllocator: nil, customBlockSource: nil, offsetToData: 0, dataLength: n, flags: kCMBlockBufferAssureMemoryNowFlag, blockBufferOut: &block) == noErr, let block,
              CMBlockBufferReplaceDataBytes(with: b.data, blockBuffer: block, offsetIntoDestination: 0, dataLength: n) == noErr,
              CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: nil, dataBuffer: block, formatDescription: soundFormat, sampleCount: CMItemCount(b.packetCount), presentationTimeStamp: CMTime(value: Int64((t * soundRate).rounded()), timescale: Int32(soundRate)), packetDescriptions: about, sampleBufferOut: &s) == noErr, let s else { return }
        sounds.append(s)
        open(); flush()
    }

    /// The file can only be opened once the format of both tracks is known.
    private func open() {
        guard video == nil, let first = pictures.first, let vf = first.formatDescription, let soundFormat else { return }
        let v = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: vf)
        let a = AVAssetWriterInput(mediaType: .audio, outputSettings: nil, sourceFormatHint: soundFormat)
        v.expectsMediaDataInRealTime = true; a.expectsMediaDataInRealTime = true
        guard writer.canAdd(v), writer.canAdd(a) else { return fail() }
        writer.add(v); writer.add(a)
        guard writer.startWriting() else { return fail() }
        writer.startSession(atSourceTime: first.presentationTimeStamp)
        begin = first.presentationTimeStamp.seconds
        video = v; sound = a
        // Sound from before the first picture has no place in the file.
        sounds.removeAll { $0.presentationTimeStamp.seconds < begin - 0.001 }
        onState?(1)
    }

    private func flush() {
        guard let video, let sound else { if pictures.count > 600 { fail() }; return }
        while video.isReadyForMoreMediaData, !pictures.isEmpty {
            let s = pictures.removeFirst()
            guard video.append(s) else { return fail() }
            let t = s.presentationTimeStamp.seconds - begin
            written.with { $0 = max($0, t) }
        }
        while sound.isReadyForMoreMediaData, !sounds.isEmpty { guard sound.append(sounds.removeFirst()) else { return fail() } }
        // A disk that can't keep up for ten seconds isn't going to.
        if pictures.count > 600 { fail() }
    }

    private func fail() {
        guard !over else { return }
        over = true
        // What was written so far stays playable.
        if writer.status == .writing { video?.markAsFinished(); sound?.markAsFinished(); writer.finishWriting {} }
        notes?.close()
        onState?(3)
    }

    /// Finishes the file and then calls `done`.
    func finish(_ done: @escaping () -> Void) {
        queue.async {
            guard !self.over else { done(); return }
            guard self.video != nil else { self.over = true; self.writer.cancelWriting(); self.notes?.close(); self.onState?(3); done(); return }
            self.flush()
            self.over = true
            self.video?.markAsFinished(); self.sound?.markAsFinished()
            self.notes?.close()
            self.writer.finishWriting { self.onState?(self.writer.status == .completed ? 2 : 3); done() }
        }
    }
}

/// An optional file beside a recording that says where the pointer, the zoom and the webcam were.
/// The format is described in docs/METADATA.md. It has no text, no keys and no window titles.
final class Notes {
    private var file: FileHandle?
    private var last: (cursor: SIMD2<Double>, view: SIMD4<Double>, frame: SIMD4<Double>, cam: SIMD4<Double>)?
    private var first = true, layout: Int32 = -1, hidden = false
    private static let layouts = ["full", "floating", "facecam", "side", "presenter", "vertical"]
    private var out = Data(), sent = 0.0

    init?(_ url: URL, w: Int, h: Int, fps: Int, sourceW: Int, sourceH: Int, scale: Double) {
        guard !FileManager.default.fileExists(atPath: url.path), FileManager.default.createFile(atPath: url.path, contents: nil), let f = FileHandle(forWritingAtPath: url.path) else { return nil }
        file = f
        let head = "{\"format\":\"bloodcast-recording\",\"version\":1,\"output\":{\"width\":\(w),\"height\":\(h),\"fps\":\(fps)},\"source\":{\"width\":\(sourceW),\"height\":\(sourceH),\"scale\":\(scale)},\n\"events\":[\n"
        out.append(Data(head.utf8))
    }

    private func n(_ v: Double) -> String { String((v * 10000).rounded() / 10000) }
    private func box(_ b: SIMD4<Double>) -> String { "[\(n(b.x)),\(n(b.y)),\(n(b.z)),\(n(b.w))]" }
    private func put(_ t: Double, _ kind: String, _ value: String) {
        guard t >= 0 else { return }
        out.append(Data("\(first ? "" : ",\n"){\"t\":\((t * 1000).rounded() / 1000),\"type\":\"\(kind)\"\(value)}".utf8))
        first = false
        // Every two seconds, so that little is lost if the Mac stops.
        if out.count > 32768 || t - sent > 2 { sent = t; send() }
    }
    private func send() { try? file?.write(contentsOf: out); out.removeAll(keepingCapacity: true) }

    /// Only what changed is written down.
    func add(_ f: motion_Frame, _ i: motion_Input, _ shape: Int32, _ hide: Bool, at t: Double) {
        guard t >= 0 else { return }
        if hide != hidden { hidden = hide; put(t, "hidden", ",\"on\":\(hide)"); last = nil }
        if hide { return }
        if shape != layout { layout = shape; put(t, "layout", ",\"name\":\"\(Self.layouts.indices.contains(Int(shape)) ? Self.layouts[Int(shape)] : "full")\"") }
        func v(_ b: motion_Box) -> SIMD4<Double> { SIMD4(b.x, b.y, b.w, b.h) }
        func far(_ a: SIMD4<Double>, _ b: SIMD4<Double>) -> Bool { let d = a - b; return max(abs(d.x), abs(d.y), abs(d.z), abs(d.w)) > 0.0002 }
        let c = SIMD2(i.x, i.y), view = v(f.content), frame = v(f.frame), cam = f.cam_alpha > 0.5 ? v(f.cam) : SIMD4()
        if last.map({ abs($0.cursor.x - c.x) + abs($0.cursor.y - c.y) > 0.0005 }) ?? true { put(t, "cursor", ",\"x\":\(n(c.x)),\"y\":\(n(c.y))") }
        if i.presses > 0 { put(t, "click", ",\"x\":\(n(i.press_x)),\"y\":\(n(i.press_y))") }
        if last.map({ far($0.view, view) }) ?? true { put(t, "zoom", ",\"scale\":\(n(f.zoom)),\"content\":\(box(view))") }
        if last.map({ far($0.frame, frame) }) ?? true { put(t, "screen", ",\"box\":\(box(frame))") }
        if last.map({ far($0.cam, cam) }) ?? true { put(t, "camera", f.cam_alpha > 0.5 ? ",\"box\":\(box(cam))" : ",\"box\":null") }
        last = (c, view, frame, cam)
    }
    func mark(at t: Double) { put(t, "marker", "") }
    func close() {
        guard file != nil else { return }
        out.append(Data("\n]}\n".utf8))
        send()
        try? file?.close()
        file = nil
    }
}
