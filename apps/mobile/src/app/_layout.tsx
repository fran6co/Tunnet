import "react-native-gesture-handler";

import "../global.css";

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useColorScheme } from "react-native";

import { TunnetProvider } from "@/lib/tunnet-context";

export default function RootLayout() {
  const dark = useColorScheme() === "dark";
  return (
    <ThemeProvider value={dark ? DarkTheme : DefaultTheme}>
      <TunnetProvider>
        <StatusBar style="auto" />
        <Stack>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="setup" options={{ headerShown: false }} />
          <Stack.Screen name="devices" options={{ title: "Devices" }} />
          <Stack.Screen name="settings" options={{ title: "Settings" }} />
        </Stack>
      </TunnetProvider>
    </ThemeProvider>
  );
}
