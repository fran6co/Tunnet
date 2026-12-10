import { Text, View } from "react-native";

import { type Peer, PeerPath } from "@/generated/tunnet/agent_pb";
import { cn } from "@/lib/utils";

/** `online` is unset until the agent has a connection to or presence for the peer. */
function presence(peer: Peer) {
  if (peer.online === undefined) return { label: "Unknown", dot: "bg-border" };
  if (!peer.online) return { label: "Offline", dot: "bg-muted-foreground" };
  const details = [
    peer.latencyMs === undefined ? null : `${Math.round(peer.latencyMs)} ms`,
    peer.path === PeerPath.DIRECT
      ? "Direct"
      : peer.path === PeerPath.RELAY
        ? "Relay"
        : null,
  ].filter(Boolean);
  return {
    label: details.length > 0 ? details.join(" · ") : "Online",
    dot: "bg-green-500",
  };
}

export function PeerRow({ peer }: { peer: Peer }) {
  const { label, dot } = presence(peer);
  return (
    <View className="flex-row items-center gap-3 border-b border-border py-3 last:border-b-0">
      <View className={cn("size-2 rounded-full", dot)} />
      <View className="flex-1">
        <Text className="text-base text-foreground" numberOfLines={1}>
          {peer.hostname || "Unnamed device"}
        </Text>
        <Text className="font-mono text-xs text-muted-foreground" selectable>
          {peer.ip}
        </Text>
      </View>
      <Text className="text-xs text-muted-foreground">{label}</Text>
    </View>
  );
}
