import ExpoModulesCore
import NetworkExtension
import UIKit

public final class TunnetNativeModule: Module {
  private var snapshots: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("TunnetNative")

    Events("onRuntimeSnapshot")

    OnStartObserving("onRuntimeSnapshot") {
      self.snapshots?.cancel()
      // Holds the module until cancelled, which stop-observing and destroy do.
      self.snapshots = Task {
        await TunnelControl.pollSnapshots { snapshot in
          self.sendEvent("onRuntimeSnapshot", ["snapshot": snapshot])
        }
      }
    }

    OnStopObserving("onRuntimeSnapshot") {
      self.snapshots?.cancel()
      self.snapshots = nil
    }

    OnDestroy {
      self.snapshots?.cancel()
    }

    AsyncFunction("start") {
      try await TunnelControl.start()
    }

    AsyncFunction("stop") {
      try await TunnelControl.stop()
    }

    AsyncFunction("command") { (request: Data) -> Data in
      try await TunnelControl.send(.command, request)
    }

    AsyncFunction("getPlatformState") { () -> [String: Any] in
      let manager = try await TunnelControl.savedManager()
      return [
        "supported": true,
        "vpnPermissionGranted": manager != nil,
        "localNetworkAccess": "not_required",
        "notificationPermissionGranted": true,
        "serviceRunning": manager?.connection.status == .connected,
      ]
    }

    // Saving a VPN configuration is what raises the system consent prompt.
    AsyncFunction("requestVpnPermission") { () -> Bool in
      if try await TunnelControl.savedManager() != nil {
        return true
      }
      do {
        try await TunnelControl.configured(onDemand: false).saveToPreferences()
        return true
      } catch {
        return false
      }
    }

    // The agent runs without LAN discovery on iOS and posts no notification.
    AsyncFunction("requestLocalNetworkPermission") { true }
    AsyncFunction("requestNotificationPermission") { true }
  }
}

private enum TunnelControl {
  static func savedManager() async throws -> NETunnelProviderManager? {
    try await NETunnelProviderManager.loadAllFromPreferences().first
  }

  static func configured(onDemand: Bool) async throws -> NETunnelProviderManager {
    let manager = try await savedManager() ?? NETunnelProviderManager()
    let tunnel = NETunnelProviderProtocol()
    tunnel.providerBundleIdentifier = "\(Bundle.main.bundleIdentifier ?? "").tunnel"
    // Shown in Settings; the mesh has no single server.
    tunnel.serverAddress = "Tunnet"
    tunnel.providerConfiguration = [TunnelMessage.deviceNameKey: await UIDevice.current.name]
    manager.protocolConfiguration = tunnel
    manager.localizedDescription = "Tunnet"
    manager.isEnabled = true
    // On demand is the user's "stay connected" intent: iOS restarts the
    // tunnel after a reboot or an extension crash until `stop` clears it.
    manager.onDemandRules = [NEOnDemandRuleConnect()]
    manager.isOnDemandEnabled = onDemand
    return manager
  }

  static func start() async throws {
    let manager = try await configured(onDemand: true)
    try await manager.saveToPreferences()
    // A just-saved manager cannot start until it is loaded again.
    try await manager.loadFromPreferences()
    try manager.connection.startVPNTunnel()
    try await settled(manager.connection)
  }

  /// Waits until the tunnel is up, or throws the provider's reason for stopping.
  private static func settled(_ connection: NEVPNConnection) async throws {
    let began = Date()
    var leftDisconnected = false
    while Date().timeIntervalSince(began) < 30 {
      let status = connection.status
      if status == .connected {
        return
      }
      if status == .connecting || status == .reasserting {
        leftDisconnected = true
      }
      // Right after `startVPNTunnel` the status can still read disconnected.
      let stopped = status == .disconnected || status == .invalid
      if stopped && (leftDisconnected || Date().timeIntervalSince(began) > 3) {
        var reason = "The tunnel stopped while starting"
        do {
          try await connection.fetchLastDisconnectError()
        } catch {
          reason = error.localizedDescription
        }
        throw Exception(name: "ERR_TUNNET_START_FAILED", description: reason)
      }
      try await Task.sleep(nanoseconds: 200_000_000)
    }
    throw Exception(name: "ERR_TUNNET_START_FAILED", description: "The tunnel did not finish starting")
  }

  static func stop() async throws {
    guard let manager = try await savedManager() else { return }
    manager.isOnDemandEnabled = false
    try await manager.saveToPreferences()
    manager.connection.stopVPNTunnel()
  }

  static func send(_ tag: TunnelMessage, _ body: Data) async throws -> Data {
    guard
      let session = try await savedManager()?.connection as? NETunnelProviderSession,
      session.status == .connected
    else {
      throw Exception(name: "ERR_TUNNET_NOT_RUNNING", description: "Tunnet is not running")
    }
    let reply: Data? = try await withCheckedThrowingContinuation { continuation in
      do {
        try session.sendProviderMessage(Data([tag.rawValue]) + body) {
          continuation.resume(returning: $0)
        }
      } catch {
        continuation.resume(throwing: error)
      }
    }
    guard let reply else {
      throw Exception(name: "ERR_TUNNET_NO_REPLY", description: "The tunnel did not answer")
    }
    return reply
  }

  static func pollSnapshots(_ deliver: (Data) -> Void) async {
    var seen: UInt64 = 0
    while !Task.isCancelled {
      guard let reply = try? await send(.snapshotAfter, TunnelMessage.encodeSequence(seen)) else {
        // Not running. A new session numbers its snapshots from the start.
        seen = 0
        try? await Task.sleep(nanoseconds: 1_000_000_000)
        continue
      }
      guard let sequence = TunnelMessage.decodeSequence(reply) else {
        continue
      }
      seen = sequence
      deliver(Data(reply.dropFirst(8)))
    }
  }
}
