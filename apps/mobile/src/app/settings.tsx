import Constants from "expo-constants";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, View } from "react-native";

import {
  Button,
  Card,
  ErrorNote,
  InfoRow,
  SectionTitle,
} from "@/components/ui";
import { DataPlane, Lifecycle } from "@/generated/tunnet/agent_pb";
import { resetDevice, turnOff, turnOn } from "@/lib/tunnet";
import { useTunnet } from "@/lib/tunnet-context";

export default function SettingsScreen() {
  const { snapshot, running, membership, forget } = useTunnet();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = running ? snapshot : null;
  const network = live?.networks[0];

  async function leave() {
    setLeaving(true);
    setError(null);
    try {
      // The agent lives in the VPN, so it has to run to delete its state.
      if (!running) await turnOn();
      await resetDevice();
      await turnOff();
      forget();
      router.replace("/setup");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLeaving(false);
    }
  }

  function confirmLeave() {
    Alert.alert(
      "Leave network?",
      `This device leaves ${membership?.networkName ?? "the network"} and forgets its identity. You will need a new invite or token to reconnect.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: () => void leave(),
        },
      ],
    );
  }

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-6 px-5 py-4"
      contentInsetAdjustmentBehavior="automatic"
    >
      <View className="gap-2">
        <SectionTitle>This device</SectionTitle>
        <Card>
          <InfoRow label="Name" value={live?.hostname || "—"} />
          <InfoRow label="Address" value={network?.ip || "—"} />
          <InfoRow
            label="Device ID"
            value={live?.endpointId ? `${live.endpointId.slice(0, 12)}…` : "—"}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionTitle>Network</SectionTitle>
        <Card>
          <InfoRow label="Name" value={membership?.networkName ?? "—"} />
          <InfoRow
            label="Type"
            value={membership?.managed ? "Organization" : "Invite"}
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionTitle>Diagnostics</SectionTitle>
        <Card>
          <InfoRow label="VPN" value={running ? "On" : "Off"} />
          <InfoRow
            label="Agent"
            value={live ? (Lifecycle[live.lifecycle] ?? "Unknown") : "—"}
          />
          <InfoRow
            label="Traffic"
            value={
              live
                ? live.dataPlane === DataPlane.UP
                  ? "Flowing"
                  : "Paused"
                : "—"
            }
          />
          <InfoRow
            label="Uptime"
            value={live ? formatUptime(Number(live.uptimeSecs)) : "—"}
          />
          <InfoRow label="Last error" value={live?.error?.message || "None"} />
          <InfoRow
            label="App version"
            value={Constants.expoConfig?.version ?? "—"}
          />
        </Card>
      </View>

      <ErrorNote message={error} />

      <Button
        busy={leaving}
        onPress={confirmLeave}
        title={leaving ? "Leaving…" : "Leave network"}
        variant="destructive"
      />
    </ScrollView>
  );
}

function formatUptime(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
}
