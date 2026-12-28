import AppKit
import AVFoundation
import CBloodCast

// The C functions declared in bloodcast_media.h. All are called from the main thread.

private func text(_ p: UnsafePointer<UInt8>?, _ n: Int) -> String { p.map { String(decoding: UnsafeBufferPointer(start: $0, count: n), as: UTF8.self) } ?? "" }
private func copy(_ d: Data, _ out: UnsafeMutablePointer<UInt8>?, _ cap: Int) -> UInt64 {
    if let out, cap >= d.count { d.copyBytes(to: out, count: d.count) }
    return UInt64(d.count)
}
private func address(_ b: CVPixelBuffer?) -> UInt64 { b.map { UInt64(UInt(bitPattern: Unmanaged.passUnretained($0).toOpaque())) } ?? 0 }
private func main<T>(_ body: @MainActor () -> T) -> T { MainActor.assumeIsolated(body) }

@_cdecl("bc_wake_fd") public func bcWakeFd() -> Int32 { Wake.shared.reader }
@_cdecl("bc_wake_clear") public func bcWakeClear() { Wake.shared.clear() }
@_cdecl("bc_snapshot") public func bcSnapshot(_ out: UnsafeMutablePointer<BcSnapshot>) { out.pointee = Engine.shared.snapshot }
@_cdecl("bc_link") public func bcLink(_ slot: Int32, _ out: UnsafeMutablePointer<BcLink>) { out.pointee = Engine.shared.link(Int(slot)) }

@_cdecl("bc_permission") public func bcPermission(_ what: Int32) -> Int32 { Access.state(what) }
@_cdecl("bc_permission_ask") public func bcPermissionAsk(_ what: Int32) { Access.ask(what) }
@_cdecl("bc_permission_settings") public func bcPermissionSettings(_ what: Int32) { Access.settings(what) }
@_cdecl("bc_relaunch") public func bcRelaunch() {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/bin/sh")
    p.arguments = ["-c", "sleep 0.7; exec /usr/bin/open \"$0\"", Bundle.main.bundlePath]
    try? p.run()
}

@_cdecl("bc_sources_refresh") public func bcSourcesRefresh() { Sources.shared.refresh() }
@_cdecl("bc_sources") public func bcSources(_ out: UnsafeMutablePointer<UInt8>?, _ cap: Int) -> UInt64 { copy(Sources.shared.json, out, cap) }
@_cdecl("bc_devices") public func bcDevices(_ out: UnsafeMutablePointer<UInt8>?, _ cap: Int) -> UInt64 { copy(Devices.shared.json, out, cap) }
@_cdecl("bc_thumb_take") public func bcThumbTake(_ slot: UnsafeMutablePointer<UInt32>) -> UInt64 {
    guard let (s, b) = Sources.shared.takeThumb() else { return 0 }
    slot.pointee = s
    return address(b)
}

@_cdecl("bc_canvas") public func bcCanvas(_ w: Int32, _ h: Int32, _ fps: Int32) { Engine.shared.setCanvas(Int(w), Int(h), Int(fps)) }
@_cdecl("bc_source") public func bcSource(_ kind: Int32, _ id: UInt64) { Engine.shared.setSource(kind, id) }
@_cdecl("bc_camera") public func bcCamera(_ id: UnsafePointer<UInt8>?, _ n: Int) { Engine.shared.setCamera(text(id, n)) }
@_cdecl("bc_mic") public func bcMic(_ id: UnsafePointer<UInt8>?, _ n: Int) { Engine.shared.setMic(text(id, n)) }
@_cdecl("bc_mic_muted") public func bcMicMuted(_ on: Int32) { Engine.shared.setMuted(on != 0) }
@_cdecl("bc_system_audio") public func bcSystemAudio(_ on: Int32) { Engine.shared.setComputerSound(on != 0) }
@_cdecl("bc_motion") public func bcMotion(_ c: UnsafePointer<motion_Config>) { Engine.shared.setMotion(c.pointee) }
@_cdecl("bc_style") public func bcStyle(_ s: UnsafePointer<BcStyle>) { Engine.shared.setStyle(s.pointee) }
@_cdecl("bc_picture") public func bcPicture(_ place: Int32, _ path: UnsafePointer<UInt8>?, _ n: Int) -> Int32 { Engine.shared.setPicture(text(path, n), camera: place == 1) ? 1 : 0 }
@_cdecl("bc_privacy") public func bcPrivacy(_ on: Int32, _ screen: Int32, _ camera: Int32, _ sound: Int32, _ t: UnsafePointer<UInt8>?, _ n: Int) {
    Engine.shared.setPrivacy(.init(on: on != 0, screen: screen != 0, camera: camera != 0, text: text(t, n)), quiet: on != 0 && sound != 0)
}
@_cdecl("bc_discard") public func bcDiscard() { Engine.shared.discard() }
@_cdecl("bc_protect") public func bcProtect(_ ids: UnsafePointer<UInt8>?, _ n: Int) { Engine.shared.setProtected(Set(text(ids, n).split(separator: "\n").map(String.init))) }
@_cdecl("bc_preview_take") public func bcPreviewTake() -> UInt64 { address(Engine.shared.takePreview()) }

@_cdecl("bc_publish") public func bcPublish(_ slot: Int32, _ url: UnsafePointer<UInt8>?, _ un: Int, _ key: UnsafePointer<UInt8>?, _ kn: Int, _ video: Int32, _ audio: Int32, _ keyframe: Int32, _ delay: Double) -> UInt32 {
    Engine.shared.publish(Int(slot), url: text(url, un), key: text(key, kn), videoKbps: Int(video), soundKbps: Int(audio), keyframeSeconds: Int(keyframe), delay: delay)
}
@_cdecl("bc_unpublish") public func bcUnpublish(_ slot: Int32) { Engine.shared.unpublish(Int(slot)) }
@_cdecl("bc_record") public func bcRecord(_ path: UnsafePointer<UInt8>?, _ n: Int, _ video: Int32, _ audio: Int32, _ notes: Int32) {
    Engine.shared.record(path: text(path, n), videoKbps: Int(video), soundKbps: Int(audio), notes: notes != 0)
}
@_cdecl("bc_record_stop") public func bcRecordStop() { Engine.shared.stopRecording() }
@_cdecl("bc_record_path") public func bcRecordPath(_ out: UnsafeMutablePointer<UInt8>?, _ cap: Int) -> UInt64 { copy(Data(Engine.shared.recorded.now.utf8), out, cap) }
@_cdecl("bc_record_mark") public func bcRecordMark() { Engine.shared.mark() }
@_cdecl("bc_shutdown") public func bcShutdown(_ ms: Int32) { Engine.shared.shutdown(Int(ms)) }

@_cdecl("bc_menubar") public func bcMenubar(_ live: Int32, _ canStart: Int32, _ mic: Int32, _ hasMic: Int32, _ camera: Int32, _ hasCamera: Int32, _ hidden: Int32, _ recording: Int32, _ locked: Int32, _ status: UnsafePointer<UInt8>?, _ n: Int) {
    let s = text(status, n)
    main { MenuBar.shared.update(.init(live: live != 0, canStart: canStart != 0, mic: mic != 0, hasMic: hasMic != 0, camera: camera != 0, hasCamera: hasCamera != 0, hidden: hidden != 0, recording: recording != 0, locked: locked != 0, status: s)) }
}
@_cdecl("bc_action_take") public func bcActionTake() -> Int32 { MenuBar.actions.with { $0.isEmpty ? 0 : $0.removeFirst() } }
@_cdecl("bc_titlebar") public func bcTitlebar(_ x0: Double, _ x1: Double) { main { TitleBar.open(x0, x1) } }
@_cdecl("bc_front") public func bcFront() { main { NSApplication.shared.activate() } }
@_cdecl("bc_reveal") public func bcReveal(_ path: UnsafePointer<UInt8>?, _ n: Int) { NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: text(path, n))]) }
@_cdecl("bc_camera_effects") public func bcCameraEffects() { AVCaptureDevice.showSystemUserInterface(.videoEffects) }
@_cdecl("bc_test_pointer") public func bcTestPointer(_ x: Double, _ y: Double, _ down: Int32) { Engine.shared.pretend(x, y, down: down != 0) }
@_cdecl("bc_test_shortcut") public func bcTestShortcut(_ code: Int32, _ letter: UInt32, _ command: Int32) { Engine.shared.shortcuts.show(code, letter, command != 0 ? .maskCommand : []) }
@_cdecl("bc_now") public func bcNow() -> Double { hostNow() }
@_cdecl("bc_pump") public func bcPump(_ seconds: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: seconds)) }
