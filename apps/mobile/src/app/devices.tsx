import { ScrollView, Text } from "react-native";

import { PeerRow } from "@/components/peer-row";
import { Card } from "@/components/ui";
import { useTunnet } from "@/lib/tunnet-context";

export default function DevicesScreen() {
  const { snapshot, running } = useTunnet();
  const peers = running
    ? [...(snapshot?.peers ?? [])].sort(
        (a, b) =>
          Number(b.online ?? false) - Number(a.online ?? false) ||
          a.hostname.localeCompare(b.hostname),
      )
    : [];

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="px-5 py-4"
      contentInsetAdjustmentBehavior="automatic"
    >
      <Card className="gap-0 py-1">
        {peers.length === 0 ? (
          <Text className="py-3 text-sm text-muted-foreground">
            {running
              ? "No other devices yet."
              : "Turn on Tunnet to see devices."}
          </Text>
        ) : (
          peers.map((peer) => <PeerRow key={peer.endpointId} peer={peer} />)
        )}
      </Card>
    </ScrollView>
  );
}
