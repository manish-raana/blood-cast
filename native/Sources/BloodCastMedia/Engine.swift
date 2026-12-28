import AppKit
import AVFoundation
import CBloodCast
import VideoToolbox

/// Joins capture, compositing, encoding and publishing, and keeps the numbers Blood reads.
final class Engine: @unchecked Sendable {
    static let shared = Engine()

    /// Privacy mode, as the person set it up.
    struct Privacy { var on = false, screen = true, camera = true, text = "Be right back." }

    let queue = DispatchQueue(label: "bloodcast.engine", qos: .userInteractive)
    let shortcuts = Shortcuts()
    private let snap = Locked(BcSnapshot())
    private let screen: ScreenCapture, camera: Camera, sound = Sound(), cursor = CursorWatch()
    private let preview = Locked<(next: CVPixelBuffer?, lent: [CVPixelBuffer])>((nil, []))
    /// One for each slot. They share everything up to the encoder.
    private let outlets = (0..<Int(BC_SLOTS)).map { _ in Outlet() }
    private var onAir: Bool { outlets.contains(where: \.isOpen) }
    private let recording = Locked<Recorder?>(nil)
    /// With the privacy delay on, packets for the destinations go through this. A recording isn't delayed.
    private let line = Locked<DelayLine?>(nil)
    /// The newest recording's path.
    let recorded = Locked("")

    // Everything below belongs to `queue`.
    private let art = Compositor(), pointer = Pointer()
    private var canvas = (w: 1920, h: 1080, fps: 30)
    private var source: (kind: Int32, id: UInt64) = (0, 0), wantsSound = false
    private var cameraID = "", micID = ""
    private var shot: ScreenCapture.Frame?, face: CVPixelBuffer?, last: CVPixelBuffer?
    /// Where the person is in `face`, found while the style wants another background.
    private var person: CVPixelBuffer?
    private let cutout = Cutout()
    /// Faces in the webcam picture, looked for while the touch-up is on.
    private var faces: [Face] = [], seeking = false
    /// Webcam pictures to pass over before looking again: none while a face moves, two while it is still.
    private var skip = 0
    private let finder = FaceFinder()
    private var cutting = false, waiting: CVPixelBuffer?, missed = 0
    /// Counts up whenever the webcam stops, so that nothing of it is shown afterwards.
    private var sitting = 0
    /// The webcam has filled the picture since `cam_full` was turned on.
    private var faced = false
    private var motion = motion_Config(), style = BcStyle(), director = motion_Director(), told = motion_Input(), at = motion_Frame(), keysSeen = 0
    private var protected = Set<String>(), privacy = Privacy()
    private var dirty = false, asleep = false
    /// Pictures the GPU still draws, and the ticks that wait behind them, oldest first.
    private var pending: [Slot] = [], slots = 0
    /// How many ticks a picture may take before new ones are skipped: about an eighth of a second.
    private var depth: Int { max(canvas.fps / 8, 4) }
    private struct Slot {
        let id: Int, time: Double
        /// Whether this tick goes to the encoder, and whether it has a new picture to show or repeats the last.
        let out: Bool
        var show: Bool, ready: Bool
        let picture: CVPixelBuffer?
    }
    private var timer: DispatchSourceTimer?
    private var clockStart = 0.0, tickNumber: Int64 = -1
    private var encoder: VideoEncoder?, streamRate = (video: 0, sound: 0), keyframes = 2, first = true, inEncoder = 0
    /// The first picture after the encoder starts or changes its bitrate goes through it alone. While
    /// VideoToolbox sets up that picture's format, its service asks this process something, and a
    /// second picture at that moment leaves both waiting for each other for good.
    private var alone = false, newRate: Int?
    /// How long the stream is held back, and the encoder that will draw the privacy card over
    /// discarded seconds. It is set up before anything else is encoded: `cold` until its first
    /// picture is on the way, `warming` until that is back. Until then nothing goes to the other one.
    private var delay = 0.0, cold: VideoEncoder?, warming = false, cover: VideoEncoder?
    private var needsKey = false, rate = (video: 0, sound: 0)
    private var tally = Tally()
    private var watchers: [NSObjectProtocol] = []
    private var nap: DispatchWorkItem?

    /// What is counted between two readings of the numbers.
    private struct Tally { var since = 0.0, shots = 0, outs = 0, drawn = 0, drawing = 0.0, late = 0 }
    /// Seconds in a row in which the Mac couldn't keep up. From the third on the picture is drawn
    /// without its decorations, until it starts anew. Zoom, privacy and protected apps always stay.
    private var strained = 0
    private var plain: Bool { strained >= 3 }
    /// Tests make drawing slow with this many milliseconds.
    private let slow = ProcessInfo.processInfo.environment["BLOODCAST_TEST_SLOW"].flatMap(Double.init)
    private let encoding = Locked<(count: Int, time: Double)>((0, 0))

    private init() {
        told.source_aspect = 16.0 / 9
        screen = ScreenCapture(frames: queue, sound: sound.queue)
        camera = Camera(frames: queue)
        screen.onFrame = { [weak self] f in self?.shot = f; self?.dirty = true; self?.tally.shots += 1 }
        screen.onSound = { [weak self] s in self?.sound.addComputer(s) }
        screen.onSize = { [weak self] w, h in self?.change { $0.source_w = Int32(w); $0.source_h = Int32(h) } }
        screen.onState = { [weak self] st in
            guard let self else { return }
            self.queue.async {
                // A lost source must not leave its last picture on air.
                if st >= 3 { self.shot = nil; self.forget() }
                self.change { $0.capture_state = st }
            }
        }
        camera.onFrame = { [weak self] b in self?.saw(b) }
        camera.onState = { [weak self] st in
            guard let self else { return }
            self.queue.async { if st != 2 { self.face = nil; self.person = nil; self.waiting = nil; self.faces = []; self.sitting += 1; self.dirty = true; self.seen(faces: 0) }; self.change { $0.camera_state = st } }
        }
        cursor.onChange = { [weak self] in self?.queue.async { self?.dirty = true } }
        sound.onState = { [weak self] st in self?.change { $0.mic_state = st } }
        sound.onLevel = { [weak self] v in self?.change { $0.mic_level = v } }
        sound.onPacket = { [weak self] b, t, cookie in
            guard let self else { return }
            self.recording.now?.add(b, at: t, cookie: cookie)
            if let line = self.line.now { line.add(b, at: t); return }
            for o in self.outlets { o.sound(b, at: t) }
        }
        for o in outlets { o.onState = { [weak self] o, n, st, why in self?.queue.async { self?.linked(o, n, st, why) } } }
        watch()
        // Only for tests of the window: "X,Y" clicks there again and again, without the real pointer.
        if let p = ProcessInfo.processInfo.environment["BLOODCAST_TEST_POINTER"]?.split(separator: ",").compactMap({ Double($0) }), p.count == 2 {
            Thread.detachNewThread { [weak self] in
                while let self {
                    Thread.sleep(forTimeInterval: 6)
                    self.pretend(p[0], p[1], down: true)
                    Thread.sleep(forTimeInterval: 0.08)
                    self.pretend(p[0], p[1], down: false)
                }
            }
        }
    }

    private func change(_ body: (inout BcSnapshot) -> Void) { snap.with { body(&$0) }; Wake.shared.poke() }

    var snapshot: BcSnapshot {
        var s = snap.now
        if let r = recording.now { s.record_seconds = UInt32(r.seconds) }
        s.sources_rev = Sources.shared.rev
        s.devices_rev = Devices.shared.rev
        return s
    }
    func link(_ slot: Int) -> BcLink { outlets.indices.contains(slot) ? outlets[slot].link : BcLink() }

    // MARK: What to show

    func setCanvas(_ w: Int, _ h: Int, _ fps: Int) {
        queue.async {
            guard self.encoder == nil, w > 0, h > 0, fps > 0 else { return }
            if self.canvas.w != w || self.canvas.h != h { self.director = motion_Director() }
            self.canvas = (w, h, fps); self.pending = []; self.dirty = true
            self.sync(); self.run()
        }
    }
    func setSource(_ kind: Int32, _ id: UInt64) {
        queue.async {
            if kind != 0 { self.art.warmUp() }
            self.source = (kind, id); self.shot = nil; self.forget()
            self.director = motion_Director()
            self.change { $0.source_w = 0; $0.source_h = 0; $0.capture_state = kind == 0 ? 0 : kind >= 8 ? 2 : 1 }
            self.sound.setTesting(kind == 9)
            self.preview.with { $0.next = nil }
            self.sync(); self.run()
        }
    }
    func setCamera(_ id: String) { queue.async { if !id.isEmpty { self.art.warmUp() }; self.cameraID = id; if !self.asleep { self.camera.set(id) }; self.run() } }
    func setMic(_ id: String) { queue.async { self.micID = id; if !self.asleep { self.sound.setMic(id) } } }
    func setMuted(_ on: Bool) { sound.setMuted(on) }
    func setComputerSound(_ on: Bool) { queue.async { self.wantsSound = on; self.sync() } }
    func setMotion(_ c: motion_Config) { queue.async { self.motion = c; self.dirty = true; self.sync() } }
    func setStyle(_ s: BcStyle) {
        shortcuts.set(s.keys != 0)
        cursor.set(s.cursor != 0)
        queue.async {
            // The outline is one of an older picture by the time it is wanted again.
            if s.cam_back == 0 { self.person = nil; self.waiting = nil }
            let looks = s.cam_back != 0
            if looks != (self.style.cam_back != 0) { self.change { $0.cutout = looks ? 1 : 0 } }
            self.style = s; self.dirty = true; self.sync()
            if !self.touches { self.faces = []; self.seen(faces: 0) }
        }
    }
    func setPicture(_ path: String, camera: Bool) -> Bool {
        var url = path.isEmpty ? NSScreen.main.flatMap { NSWorkspace.shared.desktopImageURL(for: $0) } : URL(fileURLWithPath: path)
        var directory: ObjCBool = false
        // macOS answers with a folder when the desktop shows a slide show.
        if let u = url, FileManager.default.fileExists(atPath: u.path, isDirectory: &directory), directory.boolValue { url = nil }
        guard let u = url ?? (path.isEmpty ? URL(fileURLWithPath: "/System/Library/CoreServices/DefaultDesktop.heic") : nil),
              let src = CGImageSourceCreateWithURL(u as CFURL, nil),
              // Large photos are read at the size that is needed.
              let image = CGImageSourceCreateThumbnailAtIndex(src, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 2560, kCGImageSourceCreateThumbnailWithTransform: true] as CFDictionary) else { return false }
        queue.async { if camera { self.art.room = (u.path, image) } else { self.art.picture = (u.path, image) }; self.dirty = true }
        return true
    }
    func setPrivacy(_ p: Privacy, quiet: Bool) {
        sound.setQuiet(quiet)
        // Take effect now rather than on the next tick's queue turn.
        queue.sync {
            self.privacy = p; self.dirty = true
            if p.on { self.forget() }
        }
    }
    /// Throws away everything the privacy delay still holds. What was sent before stays sent.
    func discard() {
        queue.sync {
            guard let line = self.line.now else { return }
            forget()
            line.discard(blank())
            needsKey = true
        }
    }
    func setProtected(_ ids: Set<String>) {
        queue.async {
            guard self.protected != ids else { return }
            self.protected = ids
            // Until the new filter works viewers see the pause screen, not the last picture.
            if (1...3).contains(self.source.kind) { self.shot = nil; self.forget() }
            self.sync()
        }
    }
    func pretend(_ x: Double, _ y: Double, down: Bool) { queue.async { self.pointer.pretend(x, y, down: down) } }

    private func sync() {
        screen.set(.init(kind: asleep ? 0 : source.kind, id: asleep ? 0 : source.id, w: canvas.w, h: canvas.h, fps: canvas.fps, sound: wantsSound, cursor: style.cursor == 0, detail: motion.zoom_mode != 0 ? 2 : 1, protected: protected))
    }

    // MARK: The person in front of the webcam

    /// A new webcam picture. It is shown together with its own outline, never with an older one.
    private func saw(_ b: CVPixelBuffer) {
        seek(b)
        guard style.cam_back != 0 else { face = b; person = nil; dirty = true; return }
        // Until there is a first outline, what is shown is all blurred.
        if person == nil { face = b; dirty = true }
        if cutting { waiting = b; return }
        cutting = true
        let sitting = self.sitting, held = Carry(b)
        cutout.find(in: b, fine: at.cam.h > 0.55) { [weak self] m in
            guard let self else { return }
            let m = m.map(Carry.init)
            self.queue.async {
                self.cutting = false
                // The camera may have been turned off since.
                if sitting == self.sitting, self.style.cam_back != 0 {
                    self.face = held.value; self.person = m?.value; self.dirty = true
                    self.missed = m == nil ? self.missed + 1 : 0
                    let st: Int32 = m != nil ? 2 : self.missed >= 30 ? 4 : 0
                    if st != 0, st != self.snap.now.cutout { self.change { $0.cutout = st } }
                }
                if let w = self.waiting { self.waiting = nil; self.saw(w) }
            }
        }
    }

    private var touches: Bool { style.cam_skin > 0 || style.cam_glow > 0 || style.cam_eyes > 0 }
    private func seen(faces n: Int32) { if snap.now.faces != n { change { $0.faces = n } } }

    /// Looks for faces in this picture, unless it still looks at an earlier one. The picture doesn't wait for
    /// the answer: a face hardly moves in the few milliseconds that takes.
    private func seek(_ b: CVPixelBuffer) {
        guard touches, !seeking else { return }
        if skip > 0 { skip -= 1; return }
        seeking = true
        let sitting = self.sitting
        finder.find(in: b) { [weak self] found in
            guard let self else { return }
            self.queue.async {
                self.seeking = false
                guard sitting == self.sitting, self.touches else { return }
                let was = self.faces
                self.faces = FaceFinder.follow(was, found)
                self.skip = FaceFinder.rests(was, self.faces) ? 2 : 0
                self.seen(faces: Int32(self.faces.count))
            }
        }
    }

    // MARK: The clock

    private func run() {
        let needed = encoder != nil || (!asleep && (source.kind != 0 || !cameraID.isEmpty))
        timer?.cancel(); timer = nil
        guard needed else { return }
        if encoder == nil || tickNumber < 0 { clockStart = hostNow(); tickNumber = -1 }
        let t = DispatchSource.makeTimerSource(flags: .strict, queue: queue)
        t.schedule(deadline: .now(), repeating: 1 / Double(canvas.fps), leeway: .microseconds(500))
        t.setEventHandler { [weak self] in self?.tick() }
        t.resume()
        timer = t
    }

    private func tick() {
        let now = hostNow()
        let n = Int64(((now - clockStart) * Double(canvas.fps) + 0.25).rounded(.down))
        guard n > tickNumber else { return }
        if encoder != nil, !first, n > tickNumber + 1 { let late = UInt64(n - tickNumber - 1); tally.late += Int(late); snap.with { $0.frames_dropped += late } }
        tickNumber = n
        let time = clockStart + Double(n) / Double(canvas.fps)
        if source.kind == 9 { dirty = true }
        if source.kind == 8, shot == nil { shot = art.testMap(3840, 2160).map { .init(buffer: $0, content: CGRect(x: 0, y: 0, width: 3840, height: 2160)) }; dirty = true }
        move(time)
        if pending.count >= depth {
            // The GPU is far behind. `dirty` stays, so the next picture has whatever changed.
            if encoder != nil { tally.late += 1; snap.with { $0.frames_dropped += 1 } }
        } else if dirty { compose(time) } else if encoder != nil { queued(time, nil, show: false) }
        measure(now)
    }

    // MARK: Pictures in order

    /// Adds a tick. It is sent at once unless an earlier picture is still being drawn.
    private func queued(_ time: Double, _ picture: CVPixelBuffer?, show: Bool, ready: Bool = true) {
        pending.append(Slot(id: slots, time: time, out: encoder != nil, show: show, ready: ready, picture: picture))
        slots += 1
        flush()
    }
    private func drawn(_ id: Int, _ worked: Bool, _ took: Double) {
        tally.drawn += 1; tally.drawing += took
        // It may have been taken out in the meantime, and then it is never shown.
        guard let i = pending.firstIndex(where: { $0.id == id }) else { return }
        pending[i].ready = true
        if !worked { pending[i].show = false }
        flush()
    }
    private func flush() {
        while let s = pending.first, s.ready {
            if s.out, let encoder {
                if warming { return }
                if alone || newRate != nil || cold != nil, inEncoder > 0 { return }
                if let c = cold { warm(c); return }
                if let r = newRate { newRate = nil; alone = true; encoder.setRate(r) }
            }
            pending.removeFirst()
            if s.show {
                last = s.picture
                // One poke for each picture taken: a hidden window takes none and is left to sleep.
                if let made = s.picture {
                    let first = preview.with { p in let f = p.next == nil; p.next = made; return f }
                    if first { Wake.shared.poke() }
                }
            }
            if s.out { encode(s.time) }
        }
    }
    /// Sends one picture through the encoder for the privacy card, with nothing else under way.
    private func warm(_ c: VideoEncoder) {
        cold = nil
        guard let line = self.line.now, let card = blank() else { return }
        warming = true
        c.encode(card, at: .zero, length: CMTime(value: 1, timescale: CMTimeScale(canvas.fps)), key: true) { [weak self] _ in
            guard let self else { return }
            self.queue.async {
                guard self.line.now === line else { return }
                self.warming = false
                line.ready(c)
                self.flush()
            }
        }
    }
    /// What was on screen until now may no longer be shown: not the last picture again, and not the
    /// ones that are still being drawn.
    private func forget() {
        let lost = pending.filter(\.out).count
        if lost > 0 { snap.with { $0.frames_dropped += UInt64(lost) } }
        pending = []; last = nil; dirty = true
        preview.with { $0.next = nil }
    }

    /// Asks Blood's director where everything goes in this picture.
    private func move(_ time: Double) {
        var i = motion_Input()
        i.time = time
        i.x = told.x; i.y = told.y
        if let c = shot?.content, c.height > 0 { i.source_aspect = c.width / c.height } else { i.source_aspect = told.source_aspect }
        if source.kind != 0 {
            let area = pointer.area(source.kind, source.id, screen.display.now)
            pointer.read(&i, kind: source.kind, id: source.id, area: area, wantsCaret: motion.zoom_mode == 3)
        }
        let keys = shortcuts.now
        if keys.count != keysSeen { keysSeen = keys.count; i.shortcut = 1 }
        var c = motion
        c.aspect = Double(canvas.w) / Double(canvas.h)
        let was = at
        motion_direct(&director, &c, &i, &at)
        told = i
        if at.moving != 0 || was.moving != 0 || i.shortcut != 0 { dirty = true }
        // The pointer only needs a new picture while BloodCast draws it, or draws something around it.
        if style.cursor != 0 || style.highlight != 0 || style.spotlight != 0, was.cursor_x != at.cursor_x || was.cursor_y != at.cursor_y || was.cursor_alpha != at.cursor_alpha { dirty = true }
        recording.now?.note(at, i, layout: motion.layout, hidden: privacy.on && privacy.screen, at: time)
        let place = (Float(at.cam.x), Float(at.cam.y)), before = snap.now
        if at.moving == 0, place.0 != before.cam_x || place.1 != before.cam_y { change { $0.cam_x = place.0; $0.cam_y = place.1 } }
    }

    private func compose(_ time: Double) {
        dirty = false
        var s = Compositor.Scene()
        s.screen = shot; s.camera = face; s.person = person; s.faces = faces; s.at = at; s.style = style
        s.points = screen.points.now
        if source.kind >= 8 { s.points = 1512 }
        if source.kind == 9, let b = art.testCard(canvas.w, canvas.h, at: time) { s.screen = .init(buffer: b, content: CGRect(x: 0, y: 0, width: canvas.w, height: canvas.h)) }
        s.cursor = cursor.now
        s.keys = style.keys != 0 ? shortcuts.now.picture : nil
        if plain {
            if s.style.background == 3 { (s.style.background, s.style.color_a, s.style.color_b) = (2, 0x3A3A40, 0x17171A) }
            s.style.cam_shadow = 0; s.style.ripple = 0; s.style.highlight = 0; s.at.shadow = 0
        }
        if let slow, !plain { Thread.sleep(forTimeInterval: slow / 1000) }
        // The last word: whatever was decided above, privacy mode takes it out here.
        if privacy.on {
            if privacy.screen { s.screen = nil; s.cover = privacy.text }
            if privacy.camera { s.camera = nil }
            s.keys = nil
        } else if (1...3).contains(source.kind), s.screen == nil, encoder != nil, motion.cam_full == 0 {
            // Nothing to show, or nothing that may be shown yet.
            s.cover = privacy.text; s.camera = nil
        }
        // Someone who shows only themselves doesn't expect the screen when the webcam goes away or privacy
        // mode hides it.
        if motion.cam_full == 0 { faced = false } else if face != nil { faced = true }
        if faced, s.camera == nil { s.screen = nil; s.keys = nil; s.cover = privacy.text }
        if s.screen == nil && s.camera == nil && s.cover == nil { queued(time, nil, show: true); return }
        let id = slots
        let made = art.compose(canvas.w, canvas.h, s) { [weak self] worked, took in
            guard let self else { return }
            self.queue.async { self.drawn(id, worked, took) }
        }
        guard let made else { queued(time, nil, show: s.cover != nil); return }
        queued(time, made.buffer, show: true, ready: made.ready)
    }

    private func measure(_ now: Double) {
        if tally.since == 0 { tally.since = now }
        let span = now - tally.since
        guard span >= 1 else { return }
        if encoder != nil, !plain { strained = tally.late * 10 > canvas.fps ? strained + 1 : 0 }
        let e = encoding.with { e in let o = e; e = (0, 0); return o }, t = tally
        tally = Tally(since: now)
        var info = task_vm_info_data_t(), n = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size)
        _ = withUnsafeMutablePointer(to: &info) { $0.withMemoryRebound(to: integer_t.self, capacity: Int(n)) { task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &n) } }
        let zoom = Float(at.zoom)
        snap.with {
            $0.capture_fps = Float(Double(t.shots) / span)
            $0.output_fps = Float(Double(t.outs) / span)
            $0.render_ms = t.drawn > 0 ? Float(t.drawing / Double(t.drawn) * 1000) : 0
            $0.encode_ms = e.count > 0 ? Float(e.time / Double(e.count) * 1000) : 0
            $0.memory_mb = Float(info.phys_footprint) / 1_048_576
            $0.zoom = zoom
        }
    }

    /// Lends the newest picture. The renderer may still be reading the ones before it.
    func takePreview() -> CVPixelBuffer? {
        preview.with { p in
            guard let b = p.next else { return nil }
            p.next = nil
            p.lent.append(b)
            if p.lent.count > 3 { p.lent.removeFirst() }
            return b
        }
    }

    // MARK: Publishing

    func publish(_ slot: Int, url: String, key: String, videoKbps: Int, soundKbps: Int, keyframeSeconds: Int, delay: Double) -> UInt32 {
        queue.sync {
            guard outlets.indices.contains(slot) else { return 0 }
            art.warmUp()
            let o = outlets[slot]
            leave(o)
            if !outlets.contains(where: \.isOn) { snap.with { $0.frames_dropped = 0 } }
            streamRate = (videoKbps, soundKbps)
            keyframes = keyframeSeconds
            self.delay = delay
            let n = o.start(.init(url: url, key: key, w: canvas.w, h: canvas.h, fps: canvas.fps, videoKbps: videoKbps, soundKbps: soundKbps))
            Wake.shared.poke()
            return n
        }
    }
    func unpublish(_ slot: Int) {
        queue.sync {
            guard outlets.indices.contains(slot) else { return }
            leave(outlets[slot])
            Wake.shared.poke()
        }
    }
    /// Ends one destination's connection. The last one takes the stream off the air.
    private func leave(_ o: Outlet) {
        let was = onAir
        o.stop()
        if was, !onAir { offAir(); run() }
    }
    func shutdown(_ ms: Int) {
        // Nothing in here may keep the app from quitting, whatever the queue is waiting for.
        let saved = DispatchSemaphore(value: 0), left = DispatchSemaphore(value: 0)
        let end = DispatchTime.now() + .milliseconds(ms)
        queue.async { if let r = self.recording.with({ r in let o = r; r = nil; return o }) { r.finish { saved.signal() } } else { saved.signal() } }
        DispatchQueue.global(qos: .userInitiated).async { for i in self.outlets.indices { self.unpublish(i) }; left.signal() }
        _ = saved.wait(timeout: end)
        guard left.wait(timeout: end) == .success else { return }
        let last = hostNow() + Double(ms) / 1000
        for o in outlets { o.wait(Int(max(last - hostNow(), 0) * 1000)) }
    }

    private func linked(_ o: Outlet, _ n: UInt32, _ st: Int32, _ why: Int32) {
        guard o.isCurrent(n) else { return }
        defer { Wake.shared.poke() }
        if st == 2 {
            // Whoever comes first starts the encoder. The others join what is already running.
            if !onAir, !(holdBack() && encodeAt(streamRate.video, streamRate.sound)) {
                offAir()
                o.stop()
                o.fail(5)
                return
            }
            // The connection starts with a whole picture.
            needsKey = true
            o.open()
        } else if st == 3 {
            let was = onAir
            o.fail(why)
            if was, !onAir { offAir(); run() }
        }
    }

    // MARK: Encoding, once for the stream and the recording

    /// Starts the encoder, or changes the bitrate of the one that runs.
    private func encodeAt(_ video: Int, _ audio: Int) -> Bool {
        rate = (video, audio)
        if encoder != nil { newRate = video; return true }
        guard let e = try? VideoEncoder(width: canvas.w, height: canvas.h, fps: canvas.fps, kbps: video, keyframeSeconds: keyframes) else { return false }
        strained = 0
        encoder = e; pending = []; alone = true; newRate = nil; first = true; tickNumber = -1; inEncoder = 0; dirty = true
        wake()
        run()
        change { $0.hardware_encoder = e.hardware ? 1 : 0 }
        return true
    }
    /// Sets up the privacy delay, if it is on. Without its second encoder there is nothing to put in
    /// the place of discarded pictures, so then the stream doesn't start.
    private func holdBack() -> Bool {
        guard delay > 0 else { return true }
        guard let c = try? VideoEncoder(width: canvas.w, height: canvas.h, fps: canvas.fps, kbps: streamRate.video, keyframeSeconds: keyframes),
              let l = DelayLine(delay: delay, fps: canvas.fps, soundKbps: streamRate.sound, outlets: outlets, onLost: { [weak self] in
                  self?.snap.with { $0.frames_dropped += 1 }
              }) else { return false }
        cold = c; cover = c; warming = false
        line.with { $0 = l }
        return true
    }
    /// Sends no more packets, not even those that the privacy delay still holds. The encoder goes on for a recording and ends without one.
    private func offAir() {
        line.with { l in let o = l; l = nil; return o }?.stop()
        cover?.close()
        cover = nil; cold = nil; warming = false
        if recording.now == nil { endEncoding() } else { newRate = recordRate.video }
    }
    private func endEncoding() {
        guard let e = encoder else { return }
        encoder = nil
        sound.stop()
        e.close()
        change { $0.hardware_encoder = 0 }
    }

    private func encode(_ time: Double) {
        guard let encoder, let picture = last ?? blank() else { return }
        if inEncoder > 4 { snap.with { $0.frames_dropped += 1 }; return }
        // Over a second and a half of unsent data means the network can't keep up. Skipping frames
        // before the encoder sees them keeps every frame that is sent decodable. That only works while
        // nobody else needs them. With a recording, a second destination or the privacy delay, the
        // outlet itself skips to the next whole picture instead.
        let line = self.line.now, mark = line?.mark ?? 0
        let open = outlets.filter(\.isOpen)
        let alone = line == nil && recording.now == nil && open.count == 1
        if alone, open[0].isBehind { open[0].countDrop(); return }
        if first { first = false; needsKey = true; sound.start(at: time, kbps: rate.sound) }
        let key = needsKey, began = hostNow()
        needsKey = false
        inEncoder += 1; tally.outs += 1
        let scale: CMTimeScale = 90000
        encoder.encode(picture, at: CMTime(seconds: time, preferredTimescale: scale), length: CMTime(value: CMTimeValue(scale) / CMTimeValue(canvas.fps), timescale: scale), key: key) { [weak self] s in
            guard let self else { return }
            self.queue.async {
                guard self.encoder === encoder else { return }
                self.inEncoder = max(self.inEncoder - 1, 0); self.alone = false
                self.flush()
            }
            self.encoding.with { $0.count += 1; $0.time += hostNow() - began }
            guard let s else {
                self.snap.with { $0.frames_dropped += 1 }
                if key, line != nil { self.queue.async { self.needsKey = true } }
                return
            }
            self.recording.now?.add(s)
            if let line { line.add(s, at: time, mark: mark); return }
            guard let plain = s.retimed(s.presentationTimeStamp) else { return }
            for o in self.outlets { o.video(plain, key: s.isKey, at: time, whole: alone) }
        }
    }

    // MARK: Recording

    private var recordRate = (video: 0, sound: 0)

    func record(path: String, videoKbps: Int, soundKbps: Int, notes: Bool) {
        queue.async {
            guard self.recording.now == nil else { return }
            self.art.warmUp()
            let url = Recorder.name(path), s = self.snap.now
            self.recorded.with { $0 = url.path }
            let points = self.screen.points.now
            let n = notes ? Notes(url.deletingPathExtension().appendingPathExtension("json"), w: self.canvas.w, h: self.canvas.h, fps: self.canvas.fps, sourceW: Int(s.source_w), sourceH: Int(s.source_h), scale: s.source_w > 0 ? (Double(s.source_w) / points * 100).rounded() / 100 : 1) : nil
            guard let r = try? Recorder(url, notes: n) else { self.change { $0.record_state = 3 }; return }
            r.onState = { [weak r] st in
                let e = Engine.shared
                e.change { $0.record_state = st }
                if st == 3 { e.queue.async { if e.recording.now === r { e.stopRecordingNow() } } }
            }
            self.recordRate = (videoKbps, soundKbps)
            self.recording.with { $0 = r }
            self.change { $0.record_state = 1; $0.record_seconds = 0 }
            let ok = self.encoder != nil || self.encodeAt(videoKbps, soundKbps)
            self.needsKey = true
            if !ok { self.recording.with { $0 = nil }; self.change { $0.record_state = 3 } }
        }
    }
    func stopRecording() { queue.async { self.stopRecordingNow() } }
    private func stopRecordingNow() {
        guard let r = recording.with({ r in let o = r; r = nil; return o }) else { return }
        if !onAir { endEncoding(); run() }
        r.finish {}
    }
    func mark() { queue.async { self.recording.now?.mark(at: hostNow()) } }

    /// Before the first capture arrives there is still a picture to send.
    private func blank() -> CVPixelBuffer? { art.privacyCard(canvas.w, canvas.h, privacy.text) }

    // MARK: Resting

    /// With nobody watching the preview and nothing on air, stop capturing altogether.
    private func watch() {
        watchers.append(NotificationCenter.default.addObserver(forName: NSApplication.didChangeOcclusionStateNotification, object: nil, queue: .main) { [weak self] _ in
            let seen = MainActor.assumeIsolated { NSApplication.shared.occlusionState.contains(.visible) }
            self?.queue.async { seen ? self?.wake() : self?.drowse() }
        })
        watchers.append(NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in
            Sources.shared.refresh()
            self?.queue.async { if let self, !self.asleep, self.source.kind == 1 || self.source.kind == 3 { self.screen.reopen() } }
        })
        for (n, on) in [(NSApplication.didBecomeActiveNotification, true), (NSApplication.didResignActiveNotification, false)] {
            watchers.append(NotificationCenter.default.addObserver(forName: n, object: nil, queue: .main) { _ in Pointer.ours.with { $0 = on } })
        }
        // With protected apps, one that starts is left out of a shared display until this says otherwise.
        for n in [NSWorkspace.didLaunchApplicationNotification, NSWorkspace.didActivateApplicationNotification, NSWorkspace.activeSpaceDidChangeNotification] {
            watchers.append(NSWorkspace.shared.notificationCenter.addObserver(forName: n, object: nil, queue: .main) { [weak self] _ in
                for wait in [0.1, 1.5] { DispatchQueue.global().asyncAfter(deadline: .now() + wait) { self?.screen.admit() } }
            })
        }
    }
    private func drowse() {
        nap?.cancel()
        let w = DispatchWorkItem { [weak self] in
            guard let self, !self.outlets.contains(where: \.isOn), self.recording.now == nil, !self.asleep else { return }
            self.asleep = true
            self.sync(); self.camera.set(""); self.sound.setMic(""); self.run()
        }
        nap = w
        queue.asyncAfter(deadline: .now() + 3, execute: w)
    }
    private func wake() {
        nap?.cancel(); nap = nil
        guard asleep else { return }
        asleep = false
        sync(); camera.set(cameraID); sound.setMic(micID); run()
    }
}
