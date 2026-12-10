import Foundation

/// First byte of a message from the app to the Packet Tunnel provider.
///
/// - `command`: followed by an encoded `Command`; the reply is an encoded
///   `NativeResult`.
/// - `snapshotAfter`: followed by the last sequence the app saw; the reply is
///   the next sequence and its encoded `Snapshot`, or empty if none arrived
///   in time.
enum TunnelMessage: UInt8 {
    case command = 1
    case snapshotAfter = 2

    static let deviceNameKey = "deviceName"

    /// Short enough that the app's poll returns before iOS gives up on the
    /// provider message.
    static let snapshotWaitMilliseconds: UInt32 = 20_000

    static func encodeSequence(_ sequence: UInt64) -> Data {
        withUnsafeBytes(of: sequence.littleEndian) { Data($0) }
    }

    static func decodeSequence(_ data: Data) -> UInt64? {
        guard data.count >= 8 else { return nil }
        return data.prefix(8).reversed().reduce(0) { $0 << 8 | UInt64($1) }
    }
}
