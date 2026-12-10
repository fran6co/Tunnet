import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button, Card, ErrorNote, Field } from "@/components/ui";
import { setupPrefill } from "@/lib/setup-link";
import { enrollManaged, joinNetwork, turnOn } from "@/lib/tunnet";
import { useTunnet } from "@/lib/tunnet-context";
import { cn } from "@/lib/utils";

type Mode = "managed" | "direct";

export default function SetupScreen() {
  const { refresh, membership } = useTunnet();
  const params = useLocalSearchParams();
  const [prefill] = useState(() => setupPrefill(params));
  const [mode, setMode] = useState<Mode>(prefill.mode);
  const [controlUrl, setControlUrl] = useState(prefill.controlUrl);
  const [token, setToken] = useState(prefill.token);
  const [inviteCode, setInviteCode] = useState(prefill.inviteCode);
  const [deviceName, setDeviceName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  // Home needs the network the agent reports, which arrives after the command returns.
  useEffect(() => {
    if (connected && membership) router.replace("/");
  }, [connected, membership]);

  const ready =
    !membership &&
    (mode === "managed"
      ? controlUrl.trim() !== "" && token.trim() !== ""
      : inviteCode.trim() !== "");

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      await turnOn();
      if (mode === "managed") {
        await enrollManaged(controlUrl.trim(), token.trim(), deviceName.trim());
      } else {
        await joinNetwork(inviteCode.trim(), deviceName.trim());
      }
      await refresh();
      setConnected(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      {/* SafeAreaView is third-party, so Uniwind does not process its className prop. */}
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          contentContainerClassName="gap-5 px-5 pb-10 pt-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="gap-2">
            <Text className="text-3xl font-semibold tracking-tight text-foreground">
              Connect this device
            </Text>
            <Text className="text-base text-muted-foreground">
              Tunnet will ask to add a VPN configuration so this device can
              reach your network.
            </Text>
          </View>

          <View
            accessibilityRole="tablist"
            className="flex-row gap-1 rounded-full border border-border bg-muted p-1"
          >
            <ModeTab
              active={mode === "managed"}
              onPress={() => setMode("managed")}
              title="Organization"
            />
            <ModeTab
              active={mode === "direct"}
              onPress={() => setMode("direct")}
              title="Invite code"
            />
          </View>

          <ErrorNote
            message={
              membership && !connected
                ? `This device is already connected to ${membership.networkName}. Leave it in Settings before connecting to another network.`
                : error
            }
          />

          <Card className="gap-4">
            {mode === "managed" ? (
              <>
                <Text className="text-sm text-muted-foreground">
                  Enroll with the control URL and token from your organization.
                </Text>
                <Field
                  inputMode="url"
                  label="Control URL"
                  onChangeText={setControlUrl}
                  placeholder="https://control.example.com"
                  value={controlUrl}
                />
                <Field
                  label="Enrollment token"
                  onChangeText={setToken}
                  secureTextEntry
                  value={token}
                />
              </>
            ) : (
              <>
                <Text className="text-sm text-muted-foreground">
                  Paste an invite code from a network coordinator.
                </Text>
                <Field
                  label="Invite code"
                  onChangeText={setInviteCode}
                  placeholder="tn_…"
                  value={inviteCode}
                />
              </>
            )}
            <Field
              label="Device name (optional)"
              onChangeText={setDeviceName}
              placeholder="How other devices see this one"
              value={deviceName}
            />
            <Button
              busy={busy}
              disabled={!ready}
              onPress={() => void connect()}
              title={busy ? "Connecting…" : "Connect"}
            />
          </Card>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function ModeTab({
  active,
  onPress,
  title,
}: {
  active: boolean;
  onPress: () => void;
  title: string;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      className={cn(
        "flex-1 items-center rounded-full py-2.5",
        active && "bg-background",
      )}
      onPress={onPress}
    >
      <Text
        className={cn(
          "text-sm font-semibold",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {title}
      </Text>
    </Pressable>
  );
}
