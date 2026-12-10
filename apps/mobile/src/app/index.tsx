import { Link, Redirect } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { PeerRow } from "@/components/peer-row";
import { Card, ErrorNote, SectionTitle, StatusDot } from "@/components/ui";
import { turnOff, turnOn } from "@/lib/tunnet";
import { useTunnet } from "@/lib/tunnet-context";
import { connectionStatus } from "@/lib/tunnet-runtime";

export default function HomeScreen() {
  const { snapshot, running, membership, refresh } = useTunnet();
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!membership) return <Redirect href="/setup" />;

  const status = connectionStatus(running, snapshot);
  const network = running ? snapshot?.networks[0] : undefined;
  const peers = running ? (snapshot?.peers ?? []) : [];

  async function setVpn(on: boolean) {
    setSwitching(true);
    setError(null);
    try {
      await (on ? turnOn() : turnOff());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      await refresh().catch(() => {});
      setSwitching(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      {/* SafeAreaView is third-party, so Uniwind does not process its className prop. */}
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerClassName="gap-6 px-5 pb-10 pt-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-3xl font-semibold tracking-tight text-foreground">
              Tunnet
            </Text>
            <Link asChild href="/settings">
              <Pressable accessibilityRole="button" hitSlop={12}>
                <Text className="text-base text-muted-foreground">
                  Settings
                </Text>
              </Pressable>
            </Link>
          </View>

          <Card>
            <View className="flex-row items-center justify-between gap-4">
              <View className="flex-1 gap-1">
                <View className="flex-row items-center gap-2">
                  <StatusDot tone={status.tone} />
                  <Text
                    className="shrink text-lg font-semibold text-foreground"
                    numberOfLines={2}
                  >
                    {status.label}
                  </Text>
                </View>
                <Text className="text-sm text-muted-foreground">
                  {membership.networkName} ·{" "}
                  {membership.managed
                    ? "Managed by your organization"
                    : "You joined this network"}
                </Text>
              </View>
              <Switch
                accessibilityLabel="VPN"
                disabled={switching}
                onValueChange={(on) => void setVpn(on)}
                value={running}
              />
            </View>
          </Card>

          <ErrorNote message={error} />

          <View className="flex-row gap-3">
            <Card className="flex-1 gap-1">
              <Text className="text-xs text-muted-foreground">
                Your address
              </Text>
              <Text className="font-mono text-base text-foreground" selectable>
                {network?.ip || "—"}
              </Text>
            </Card>
            <Card className="flex-1 gap-1">
              <Text className="text-xs text-muted-foreground">
                Other devices
              </Text>
              <Text className="text-base text-foreground">
                {network
                  ? `${network.peersOnline} online · ${network.peersTotal}`
                  : "—"}
              </Text>
            </Card>
          </View>

          <View className="gap-2">
            <View className="flex-row items-center justify-between">
              <SectionTitle>Devices</SectionTitle>
              {peers.length > 0 ? (
                <Link asChild href="/devices">
                  <Pressable accessibilityRole="button" hitSlop={12}>
                    <Text className="text-sm text-muted-foreground">
                      View all
                    </Text>
                  </Pressable>
                </Link>
              ) : null}
            </View>
            <Card className="gap-0 py-1">
              {peers.length === 0 ? (
                <Text className="py-3 text-sm text-muted-foreground">
                  {running
                    ? "No other devices yet."
                    : "Turn on Tunnet to see devices."}
                </Text>
              ) : (
                peers
                  .slice(0, 5)
                  .map((peer) => <PeerRow key={peer.endpointId} peer={peer} />)
              )}
            </Card>
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
