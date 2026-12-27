import CoreMedia
import Foundation

extension CMSampleBuffer {
    /// Whether a decoder can start here.
    var isKey: Bool {
        let a = (CMSampleBufferGetSampleAttachmentsArray(self, createIfNecessary: false) as? [[CFString: Any]])?.first
        return !(a?[kCMSampleAttachmentKey_NotSync] as? Bool ?? false)
    }
    /// The same packet, shown at `time`. It has no decode time: with no reordering that says nothing
    /// new, and HaishinKit shifts video by 66 ms when it is set.
    func retimed(_ time: CMTime) -> CMSampleBuffer? {
        var t = CMSampleTimingInfo(duration: duration, presentationTimeStamp: time, decodeTimeStamp: .invalid), out: CMSampleBuffer?
        CMSampleBufferCreateCopyWithNewTiming(allocator: nil, sampleBuffer: self, sampleTimingEntryCount: 1, sampleTimingArray: &t, sampleBufferOut: &out)
        return out
    }
}

/// Seconds on the host clock. Every video and audio time in this library is on it, which is what
/// keeps the two in step.
func hostNow() -> Double { CMClockGetTime(CMClockGetHostTimeClock()).seconds }

/// Moves a value that is safe to hand over, but that the SDK hasn't marked so, to another task.
struct Carry<T>: @unchecked Sendable { let value: T; init(_ value: T) { self.value = value } }

final class Locked<T>: @unchecked Sendable {
    private var value: T
    private let lock = NSLock()
    init(_ value: T) { self.value = value }
    @discardableResult func with<R>(_ body: (inout T) -> R) -> R { lock.lock(); defer { lock.unlock() }; return body(&value) }
    var now: T { with { $0 } }
}

/// A pipe that Blood's window loop sleeps on. Many pokes before a clear cost one byte.
final class Wake: @unchecked Sendable {
    static let shared = Wake()
    let reader: Int32
    private let writer: Int32
    private let pending = Locked(false)
    private init() {
        var fds: [Int32] = [-1, -1]
        pipe(&fds)
        reader = fds[0]; writer = fds[1]
        for fd in fds { _ = fcntl(fd, F_SETFL, O_NONBLOCK); _ = fcntl(fd, F_SETFD, FD_CLOEXEC) }
    }
    func poke() {
        let first = pending.with { p in let f = !p; p = true; return f }
        if first { var b: UInt8 = 1; _ = write(writer, &b, 1) }
    }
    func clear() {
        var b = [UInt8](repeating: 0, count: 16)
        while read(reader, &b, 16) > 0 {}
        pending.with { $0 = false }
    }
}

/// Runs async work one piece at a time, in the order it was asked for.
final class Lane: @unchecked Sendable {
    private let last = Locked<Task<Void, Never>?>(nil)
    func run(_ work: @escaping @Sendable () async -> Void) {
        last.with { l in
            let before = l
            l = Task { await before?.value; await work() }
        }
    }
}

/// The largest even size with `w` by `h`'s shape inside the canvas.
func fitted(_ w: Double, _ h: Double, in cw: Int, _ ch: Int) -> (Int, Int) {
    guard w > 0, h > 0 else { return (cw, ch) }
    let s = min(Double(cw) / w, Double(ch) / h)
    func even(_ v: Double, _ top: Int) -> Int { min(max(Int((v * s / 2).rounded()) * 2, 16), top) }
    return (even(w, cw), even(h, ch))
}
