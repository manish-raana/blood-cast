import CoreMedia
import VideoToolbox

/// Hardware H.264 at a constant bitrate.
final class VideoEncoder: @unchecked Sendable {
    struct Failed: Error { let status: OSStatus }
    private let session: VTCompressionSession
    let hardware: Bool

    init(width: Int, height: Int, fps: Int, kbps: Int, keyframeSeconds: Int) throws {
        var made: VTCompressionSession?
        let spec = [kVTVideoEncoderSpecification_RequireHardwareAcceleratedVideoEncoder: true] as CFDictionary
        let st = VTCompressionSessionCreate(allocator: nil, width: Int32(width), height: Int32(height), codecType: kCMVideoCodecType_H264, encoderSpecification: spec, imageBufferAttributes: nil, compressedDataAllocator: nil, outputCallback: nil, refcon: nil, compressionSessionOut: &made)
        guard st == noErr, let s = made else { throw Failed(status: st) }
        session = s
        @discardableResult func set(_ k: CFString, _ v: Any) -> OSStatus { VTSessionSetProperty(s, key: k, value: v as CFTypeRef) }
        set(kVTCompressionPropertyKey_RealTime, true)
        set(kVTCompressionPropertyKey_ProfileLevel, kVTProfileLevel_H264_High_AutoLevel)
        set(kVTCompressionPropertyKey_H264EntropyMode, kVTH264EntropyMode_CABAC)
        set(kVTCompressionPropertyKey_AllowFrameReordering, false)
        set(kVTCompressionPropertyKey_ExpectedFrameRate, fps)
        set(kVTCompressionPropertyKey_MaxKeyFrameInterval, fps * keyframeSeconds)
        set(kVTCompressionPropertyKey_MaxKeyFrameIntervalDuration, keyframeSeconds)
        set(kVTCompressionPropertyKey_ColorPrimaries, kCVImageBufferColorPrimaries_ITU_R_709_2)
        set(kVTCompressionPropertyKey_TransferFunction, kCVImageBufferTransferFunction_ITU_R_709_2)
        set(kVTCompressionPropertyKey_YCbCrMatrix, kCVImageBufferYCbCrMatrix_ITU_R_709_2)
        VideoEncoder.rate(s, kbps)
        let ready = VTCompressionSessionPrepareToEncodeFrames(s)
        guard ready == noErr else { VTCompressionSessionInvalidate(s); throw Failed(status: ready) }
        var used: Unmanaged<CFBoolean>?
        withUnsafeMutablePointer(to: &used) { _ = VTSessionCopyProperty(s, key: kVTCompressionPropertyKey_UsingHardwareAcceleratedVideoEncoder, allocator: nil, valueOut: $0) }
        hardware = used.map { CFBooleanGetValue($0.takeRetainedValue()) } ?? false
    }

    /// Constant bitrate where the encoder has it, otherwise an average with a one second ceiling.
    private static func rate(_ s: VTCompressionSession, _ kbps: Int) {
        if VTSessionSetProperty(s, key: kVTCompressionPropertyKey_ConstantBitRate, value: kbps * 1000 as CFNumber) != noErr {
            VTSessionSetProperty(s, key: kVTCompressionPropertyKey_AverageBitRate, value: kbps * 1000 as CFNumber)
            VTSessionSetProperty(s, key: kVTCompressionPropertyKey_DataRateLimits, value: [kbps * 1000 / 8 * 11 / 10, 1] as CFArray)
        }
    }
    /// Changes the bitrate from the next picture on.
    func setRate(_ kbps: Int) { VideoEncoder.rate(session, kbps) }

    /// `done` gets the compressed frame, or nil when the encoder dropped it.
    func encode(_ b: CVPixelBuffer, at time: CMTime, length: CMTime, key: Bool, done: @escaping (CMSampleBuffer?) -> Void) {
        let st = VTCompressionSessionEncodeFrame(session, imageBuffer: b, presentationTimeStamp: time, duration: length, frameProperties: key ? [kVTEncodeFrameOptionKey_ForceKeyFrame: true] as CFDictionary : nil, infoFlagsOut: nil) { status, flags, sample in
            done(status == noErr && !flags.contains(.frameDropped) ? sample : nil)
        }
        if st != noErr { done(nil) }
    }
    func close() { VTCompressionSessionCompleteFrames(session, untilPresentationTimeStamp: .invalid); VTCompressionSessionInvalidate(session) }
}
