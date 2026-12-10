import { Text, View } from "react-native";

import { type Peer, PeerPath } from "@/generated/tunnet/agent_pb";
import { cn } from "@/lib/utils";

export function PeerRow({ peer }: { peer: Peer }) {
  const details = [
    peer.latencyMs === undefined ? null : `${Math.round(peer.latencyMs)} ms`,
    peer.path === PeerPath.DIRECT
      ? "Direct"
      : peer.path === PeerPath.RELAY
        ? "Relay"
        : null,
  ].filter(Boolean);

  return (
    <View className="flex-row items-center gap-3 border-b border-border py-3 last:border-b-0">
      <View
        className={cn(
          "size-2 rounded-full",
          peer.online ? "bg-green-500" : "bg-muted-foreground",
        )}
      />
      <View className="flex-1">
        <Text className="text-base text-foreground" numberOfLines={1}>
          {peer.hostname || "Unnamed device"}
        </Text>
        <Text className="font-mono text-xs text-muted-foreground" selectable>
          {peer.ip}
        </Text>
      </View>
      <Text className="text-xs text-muted-foreground">
        {peer.online ? details.join(" · ") : "Offline"}
      </Text>
    </View>
  );
}
