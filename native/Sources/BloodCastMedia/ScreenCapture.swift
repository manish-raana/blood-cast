import AppKit
import CBloodCast
import ScreenCaptureKit

/// What can be shared right now.
///
/// When two programs ask at the same moment macOS may say "declined" to one of them although
/// recording is allowed, or never answer at all. So an answer is only waited for so long, and callers
/// ask again.
func shareable(_ onScreen: Bool) async throws -> SCShareableContent {
    let done = Locked(false)
    return try await withCheckedThrowingContinuation { (k: CheckedContinuation<SCShareableContent, any Error>) in
        @Sendable func finish(_ r: Result<Carry<SCShareableContent>, any Error>) { if done.with({ d in let o = d; d = true; return !o }) { k.resume(with: r.map(\.value)) } }
        SCShareableContent.getExcludingDesktopWindows(onScreen, onScreenWindowsOnly: onScreen) { c, e in finish(c.map { .success(Carry($0)) } ?? .failure(e ?? CocoaError(.featureUnsupported))) }
        DispatchQueue.global().asyncAfter(deadline: .now() + 3) { finish(.failure(CocoaError(.featureUnsupported))) }
    }
}

/// One ScreenCaptureKit stream of one display, window or app.
///
/// A source that goes away is reported as lost and nothing takes its place: choosing what to share
/// next is always the person's decision.
final class ScreenCapture: NSObject, SCStreamDelegate, SCStreamOutput, @unchecked Sendable {
    struct Want: Equatable { var kind: Int32 = 0, id: UInt64 = 0, w = 1920, h = 1080, fps = 30, sound = false
        /// The pointer is part of the picture.
        var cursor = true
        /// How far the picture is going to be zoomed into: it arrives that much larger, if it has the pixels.
        var detail = 1.0
        /// Bundle ids of apps that never appear.
        var protected: Set<String> = []
    }
    struct Frame { let buffer: CVPixelBuffer; let content: CGRect }

    let frames: DispatchQueue, sound: DispatchQueue
    var onFrame: ((Frame) -> Void)?
    var onSound: ((CMSampleBuffer) -> Void)?
    var onState: ((Int32) -> Void)?
    var onSize: ((Int, Int) -> Void)?

    /// The display that the source is on, and its points for one of its pixels' worth of width.
    let display = Locked<CGDirectDisplayID>(CGMainDisplayID())
    let points = Locked<Double>(1512)

    private let lane = Lane()
    private var stream: SCStream?          // lane only
    private var filter: SCContentFilter?   // lane only
    private var running = Want()           // lane only
    private let wanted = Locked(Want())
    private var shape = CGSize.zero        // frames queue only
    private var watch: DispatchSourceTimer?
    /// Shut from the moment something else is wanted until the old stream has ended, so that not one
    /// more picture of what was shared before gets through.
    private let shut = Locked(false)
    private var stillSince: Double?        // frames queue only
    private var away = false               // frames queue only
    private var beats = 0                  // frames queue only

    init(frames: DispatchQueue, sound: DispatchQueue) {
        self.frames = frames; self.sound = sound
        super.init()
        let t = DispatchSource.makeTimerSource(queue: frames)
        t.schedule(deadline: .now() + 1, repeating: 1, leeway: .milliseconds(200))
        t.setEventHandler { [weak self] in self?.checkAlive() }
        t.resume()
        watch = t
    }

    func set(_ want: Want) {
        let old = wanted.with { w in let o = w; w = want; return o }
        guard old != want else { return }
        let other = old.kind != want.kind || old.id != want.id || old.protected != want.protected
        if other { shut.with { $0 = true }; frames.async { self.stillSince = nil; self.away = false } }
        lane.run { await self.apply(restart: other) }
    }
    /// Opens the same source again, after the displays changed or the app came back to the front.
    func reopen() { lane.run { await self.apply(restart: true) } }

    private func apply(restart: Bool) async {
        let want = wanted.now
        if !restart, let stream, let filter, want.kind != 0 {
            running = want
            try? await stream.updateConfiguration(configuration(want, filter))
            return
        }
        if let s = stream { stream = nil; filter = nil; try? await s.stopCapture() }
        running = want
        if wanted.now == want { shut.with { $0 = false } }
        guard want.kind != 0, want.kind < 8 else { return }
        onState?(1)
        guard CGPreflightScreenCaptureAccess() else { onState?(5); return }
        // macOS sometimes turns down the first request, for example when several apps ask at once.
        for wait in [0.3, 0.7, 1.5, 0] {
            guard let error = await begin(want) else { return }
            let gone = [.userStopped, .systemStoppedStream].contains((error as? SCStreamError)?.code)
            if wait == 0 || gone || !CGPreflightScreenCaptureAccess() { report(error); return }
            try? await Task.sleep(for: .seconds(wait))
            guard wanted.now == want else { return }
        }
    }

    /// Opens the source. Says what went wrong only if trying again could help or it has to be reported.
    private func begin(_ want: Want) async -> (any Error)? {
        do {
            let content = try await shareable(false)
            guard let f = make(want, content) else { onState?(3); return nil }
            let s = SCStream(filter: f, configuration: configuration(want, f), delegate: self)
            try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: frames)
            try s.addStreamOutput(self, type: .audio, sampleHandlerQueue: sound)
            try await s.startCapture()
            guard wanted.now.kind == want.kind, wanted.now.id == want.id, wanted.now.protected == want.protected else { try? await s.stopCapture(); return nil }
            stream = s; filter = f
            points.with { $0 = Double(f.contentRect.width) }
            onSize?(Int(f.contentRect.width * CGFloat(f.pointPixelScale)), Int(f.contentRect.height * CGFloat(f.pointPixelScale)))
            onState?(2)
            return nil
        } catch { return error }
    }

    /// Whether an app must not appear. The helpers of a protected app are protected with it.
    private static func hides(_ ids: Set<String>, _ app: SCRunningApplication?) -> Bool {
        guard let id = app?.bundleIdentifier, !id.isEmpty else { return false }
        return ids.contains(id) || ids.contains { id.hasPrefix($0 + ".") }
    }

    private func make(_ want: Want, _ content: SCShareableContent) -> SCContentFilter? {
        switch want.kind {
        case 1:
            guard let d = content.displays.first(where: { UInt64($0.displayID) == want.id }) else { return nil }
            display.with { $0 = d.displayID }
            // With protected apps the picture is put together from the apps that may appear. An app
            // that starts later isn't one of them until `admit` has looked at it.
            if !want.protected.isEmpty { return SCContentFilter(display: d, including: allowed(want, content), exceptingWindows: []) }
            // BloodCast's own windows never appear in a shared display.
            return SCContentFilter(display: d, excludingApplications: content.applications.filter { $0.processID == getpid() }, exceptingWindows: [])
        case 2:
            guard let w = content.windows.first(where: { UInt64($0.windowID) == want.id }), !Self.hides(want.protected, w.owningApplication) else { return nil }
            return SCContentFilter(desktopIndependentWindow: w)
        case 3:
            guard let app = content.applications.first(where: { UInt64($0.processID) == want.id }), !Self.hides(want.protected, app) else { return nil }
            let big = content.windows.filter { $0.owningApplication?.processID == app.processID && $0.isOnScreen }.max { $0.frame.width * $0.frame.height < $1.frame.width * $1.frame.height }
            let mid = big.map { CGPoint(x: $0.frame.midX, y: $0.frame.midY) }
            guard let d = content.displays.first(where: { d in mid.map { d.frame.contains($0) } ?? false }) ?? content.displays.first else { return nil }
            display.with { $0 = d.displayID }
            return SCContentFilter(display: d, including: [app], exceptingWindows: [])
        default: return nil
        }
    }

    private func allowed(_ want: Want, _ content: SCShareableContent) -> [SCRunningApplication] {
        content.applications.filter { $0.processID != getpid() && !Self.hides(want.protected, $0) }
    }
    /// Lets apps that started since then into a shared display, unless they are protected.
    func admit() {
        let want = wanted.now
        guard want.kind == 1, !want.protected.isEmpty else { return }
        lane.run {
            guard let s = self.stream, self.wanted.now == want, let content = try? await shareable(false), let f = self.make(want, content) else { return }
            try? await s.updateContentFilter(f)
            self.filter = f
        }
    }

    private func size(_ width: Double, _ height: Double, _ scale: Double, _ want: Want) -> (Int, Int) {
        let (w, h) = fitted(width, height, in: want.w, want.h)
        let more = min(want.detail, width * scale / Double(w))
        return more <= 1.02 ? (w, h) : fitted(width, height, in: Int(Double(w) * more), Int(Double(h) * more))
    }

    private func configuration(_ want: Want, _ f: SCContentFilter) -> SCStreamConfiguration {
        let c = SCStreamConfiguration()
        let size = f.contentRect.size
        // ScreenCaptureKit scales on the GPU, so a Retina display arrives at stream size already.
        (c.width, c.height) = self.size(size.width, size.height, Double(f.pointPixelScale), want)
        c.scalesToFit = true
        c.preservesAspectRatio = true
        c.minimumFrameInterval = CMTime(value: 1, timescale: CMTimeScale(want.fps))
        c.pixelFormat = kCVPixelFormatType_32BGRA
        c.colorSpaceName = CGColorSpace.sRGB
        c.captureResolution = .best
        c.showsCursor = want.cursor
        c.ignoreShadowsSingleWindow = true
        c.queueDepth = 8
        c.capturesAudio = want.sound
        c.excludesCurrentProcessAudio = true
        c.sampleRate = 48000
        c.channelCount = 2
        return c
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer s: CMSampleBuffer, of type: SCStreamOutputType) {
        if type == .audio { onSound?(s); return }
        guard type == .screen, !shut.now else { return }
        guard let b = s.imageBuffer,
              let a = (CMSampleBufferGetSampleAttachmentsArray(s, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
              let raw = a[.status] as? Int, let status = SCFrameStatus(rawValue: raw) else { note(s); return }
        guard status == .complete else { return }
        stillSince = nil
        if away { away = false; onState?(2) }
        var content = CGRect(x: 0, y: 0, width: CVPixelBufferGetWidth(b), height: CVPixelBufferGetHeight(b))
        let scale = (a[.scaleFactor] as? CGFloat) ?? 1
        if let d = a[.contentRect] as? NSDictionary, let r = CGRect(dictionaryRepresentation: d as CFDictionary), r.width > 1, r.height > 1 {
            let px = CGRect(x: r.minX * scale, y: r.minY * scale, width: r.width * scale, height: r.height * scale).intersection(content)
            if px.width > 1, px.height > 1 { content = px }
            // The window or display changed size: ask for pictures of the new shape.
            let k = (a[.contentScale] as? CGFloat) ?? 1
            let full = CGSize(width: (r.width / max(k, 0.0001)).rounded(), height: (r.height / max(k, 0.0001)).rounded())
            if shape != .zero, abs(full.width - shape.width) > 2 || abs(full.height - shape.height) > 2 { reshape(full, scale) }
            shape = full
        }
        onFrame?(Frame(buffer: b, content: content))
    }

    /// macOS suspends the pictures of a window that was minimised, hidden or closed. It doesn't say
    /// which, and one that comes back flickers between the two states, so only a full second counts.
    private func note(_ s: CMSampleBuffer) {
        let a = (CMSampleBufferGetSampleAttachmentsArray(s, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first
        if a?[.status] as? Int == SCFrameStatus.suspended.rawValue, stillSince == nil { stillSince = hostNow() }
    }

    private func reshape(_ size: CGSize, _ scale: CGFloat) {
        lane.run {
            guard let s = self.stream, let f = self.filter else { return }
            let c = self.configuration(self.running, f)
            (c.width, c.height) = self.size(size.width, size.height, Double(scale), self.running)
            self.points.with { $0 = Double(size.width) }
            try? await s.updateConfiguration(c)
            self.onSize?(Int(size.width * scale), Int(size.height * scale))
        }
    }

    func stream(_ stream: SCStream, didStopWithError error: any Error) {
        lane.run {
            guard self.stream === stream else { return }
            self.stream = nil; self.filter = nil
            self.report(error)
        }
    }

    private func report(_ error: any Error) {
        switch (error as? SCStreamError)?.code {
        case .noWindowList?, .noDisplayList?, .noCaptureSource?, .userStopped?, .systemStoppedStream?: onState?(3)
        default: onState?(CGPreflightScreenCaptureAccess() ? 4 : 5)
        }
    }

    /// A closed window can simply stop sending frames, so look for it once a second.
    private func checkAlive() {
        let want = wanted.now
        beats += 1
        if beats % 5 == 0 { admit() }
        if let t = stillSince, !away, want.kind != 0, hostNow() - t >= 1 { away = true; onState?(6) }
        var gone = false
        if want.kind == 2 {
            var id = UnsafeRawPointer(bitPattern: UInt(want.id))
            let list = CFArrayCreate(nil, &id, 1, nil)
            gone = (CGWindowListCreateDescriptionFromArray(list) as? [Any] ?? []).isEmpty
        } else if want.kind == 3 {
            gone = kill(pid_t(want.id), 0) != 0 && errno == ESRCH
        } else { return }
        guard gone else { return }
        lane.run {
            guard self.wanted.now == want, let s = self.stream else { return }
            self.stream = nil; self.filter = nil
            try? await s.stopCapture()
            self.onState?(3)
        }
    }
}
