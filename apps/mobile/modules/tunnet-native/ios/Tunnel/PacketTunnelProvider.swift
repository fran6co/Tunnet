import NetworkExtension

final class PacketTunnelProvider: NEPacketTunnelProvider {
    override func stopTunnel(
        with reason: NEProviderStopReason,
        completionHandler: @escaping () -> Void
    ) {
        tunnet_stop()
        completionHandler()
    }
}
