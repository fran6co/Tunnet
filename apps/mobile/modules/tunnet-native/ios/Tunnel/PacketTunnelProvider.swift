import NetworkExtension
import os

/// Hosts the agent. The app drives it through `handleAppMessage`, framed as in
/// `TunnelMessage`.
final class PacketTunnelProvider: NEPacketTunnelProvider {
    private static let log = Logger(subsystem: "io.tunnet", category: "tunnel")

    // The agent blocks on tunnel settings from inside `tunnet_start`, so it
    // must never run on the queue NetworkExtension calls this provider on.
    private let agent = DispatchQueue(label: "io.tunnet.agent")
    private let messages = DispatchQueue(label: "io.tunnet.messages", attributes: .concurrent)

    override func startTunnel(
        options: [String: NSObject]?,
        completionHandler: @escaping (Error?) -> Void
    ) {
        let configuration = (protocolConfiguration as? NETunnelProviderProtocol)?.providerConfiguration
        let deviceName = configuration?[TunnelMessage.deviceNameKey] as? String ?? "iphone"
        agent.async {
            do {
                let stateDir = try FileManager.default
                    .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
                    .appendingPathComponent("tunnet", isDirectory: true)
                if let message = tunnet_start(stateDir.path, deviceName, self.host()) {
                    defer { tunnet_string_free(message) }
                    throw TunnelError.agent(String(cString: message))
                }
                completionHandler(nil)
            } catch {
                Self.log.error("agent failed to start: \(error.localizedDescription, privacy: .public)")
                completionHandler(error)
            }
        }
    }

    override func stopTunnel(
        with reason: NEProviderStopReason,
        completionHandler: @escaping () -> Void
    ) {
        agent.async {
            tunnet_stop()
            completionHandler()
        }
    }

    override func handleAppMessage(_ messageData: Data, completionHandler: ((Data?) -> Void)?) {
        messages.async {
            completionHandler?(Self.answer(messageData))
        }
    }

    private static func answer(_ message: Data) -> Data? {
        guard let tag = message.first.flatMap(TunnelMessage.init(rawValue:)) else { return nil }
        let body = message.dropFirst()
        switch tag {
        case .command:
            let result = body.withUnsafeBytes { bytes in
                tunnet_command(bytes.bindMemory(to: UInt8.self).baseAddress, bytes.count)
            }
            return take(result)
        case .snapshotAfter:
            guard let seen = TunnelMessage.decodeSequence(body) else { return nil }
            var sequence: UInt64 = 0
            var snapshot = TunnetBuf(ptr: nil, len: 0)
            guard tunnet_snapshot_wait(seen, TunnelMessage.snapshotWaitMilliseconds, &sequence, &snapshot)
                == TUNNET_WAIT_SNAPSHOT
            else {
                return Data()
            }
            return TunnelMessage.encodeSequence(sequence) + take(snapshot)
        }
    }

    private static func take(_ buffer: TunnetBuf) -> Data {
        defer { tunnet_buf_free(buffer) }
        guard let pointer = buffer.ptr else { return Data() }
        return Data(bytes: pointer, count: buffer.len)
    }

    private func host() -> TunnetHost {
        TunnetHost(
            // The provider outlives the agent: `stopTunnel` stops it first.
            ctx: Unmanaged.passUnretained(self).toOpaque(),
            establish: { ctx, request in
                guard let ctx, let request else { return -1 }
                let provider = Unmanaged<PacketTunnelProvider>.fromOpaque(ctx).takeUnretainedValue()
                return provider.establish(request.pointee)
            },
            release: { ctx in
                guard let ctx else { return }
                // Not awaited: during `stopTunnel` the system may never call back.
                Unmanaged<PacketTunnelProvider>.fromOpaque(ctx).takeUnretainedValue()
                    .setTunnelNetworkSettings(nil) { _ in }
            },
            wrap: { _, input, inputLength, output, outputCapacity in
                seal(input, inputLength, output, outputCapacity, EnclaveSealer.wrap)
            },
            unwrap: { _, input, inputLength, output, outputCapacity in
                seal(input, inputLength, output, outputCapacity, EnclaveSealer.unwrap)
            }
        )
    }

    private func establish(_ request: TunnetTunRequest) -> Int32 {
        let addresses = strings(request.addresses, request.addresses_len)
        let routes = UnsafeBufferPointer(start: request.routes, count: request.routes_len).map {
            NEIPv4Route(
                destinationAddress: String(cString: $0.destination),
                subnetMask: String(cString: $0.mask)
            )
        }

        // The mesh has no single remote endpoint; the API still requires one.
        let settings = NEPacketTunnelNetworkSettings(tunnelRemoteAddress: "127.0.0.1")
        let ipv4 = NEIPv4Settings(
            addresses: addresses,
            subnetMasks: addresses.map { _ in "255.255.255.255" }
        )
        ipv4.includedRoutes = routes
        settings.ipv4Settings = ipv4
        let dns = NEDNSSettings(servers: strings(request.dns, request.dns_len))
        // An empty match domain sends every query to the in-tunnel resolver.
        dns.matchDomains = [""]
        settings.dnsSettings = dns
        settings.mtu = NSNumber(value: request.mtu)

        guard apply(settings) else { return -1 }
        return tunnet_dup_utun_fd()
    }

    private func apply(_ settings: NEPacketTunnelNetworkSettings) -> Bool {
        let done = DispatchSemaphore(value: 0)
        var failure: Error?
        setTunnelNetworkSettings(settings) { error in
            failure = error
            done.signal()
        }
        done.wait()
        if let failure {
            Self.log.error("tunnel settings rejected: \(failure.localizedDescription, privacy: .public)")
        }
        return failure == nil
    }
}

private enum TunnelError: LocalizedError {
    case agent(String)

    var errorDescription: String? {
        switch self {
        case .agent(let message): message
        }
    }
}

private func strings(_ pointer: UnsafePointer<UnsafePointer<CChar>?>?, _ count: Int) -> [String] {
    UnsafeBufferPointer(start: pointer, count: count).compactMap { $0.map { String(cString: $0) } }
}

private func seal(
    _ input: UnsafePointer<UInt8>?,
    _ inputLength: Int,
    _ output: UnsafeMutablePointer<UInt8>?,
    _ outputCapacity: Int,
    _ operation: (Data) throws -> Data
) -> Int32 {
    do {
        let result = try operation(Data(bytes: input!, count: inputLength))
        guard result.count <= outputCapacity else {
            return -EnclaveSealer.Failure.operationFailed.rawValue
        }
        result.copyBytes(to: output!, count: result.count)
        return Int32(result.count)
    } catch let failure as EnclaveSealer.Failure {
        return -failure.rawValue
    } catch {
        return -EnclaveSealer.Failure.operationFailed.rawValue
    }
}
