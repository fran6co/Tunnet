import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from "react-native";

import type { ConnectionStatus } from "@/lib/tunnet-runtime";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        "gap-3 rounded-2xl border border-border bg-card p-4",
        className,
      )}
    >
      {children}
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <Text className="px-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
      {children}
    </Text>
  );
}

const buttonStyles = {
  primary: ["bg-primary", "text-primary-foreground"],
  outline: ["border border-border bg-card", "text-foreground"],
  destructive: ["border border-destructive/40", "text-destructive"],
} as const;

export function Button({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  busy = false,
}: {
  title: string;
  onPress: () => void;
  variant?: keyof typeof buttonStyles;
  disabled?: boolean;
  busy?: boolean;
}) {
  const [container, label] = buttonStyles[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      className={cn(
        "h-12 flex-row items-center justify-center gap-2 rounded-xl px-4 active:opacity-80",
        container,
        (disabled || busy) && "opacity-50",
      )}
      disabled={disabled || busy}
      onPress={onPress}
    >
      {busy ? <ActivityIndicator /> : null}
      <Text className={cn("text-base font-semibold", label)}>{title}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  ...input
}: { label: string } & Omit<TextInputProps, "className">) {
  return (
    <View className="gap-1.5">
      <Text className="text-sm font-medium text-foreground">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        className="h-12 rounded-xl border border-input bg-background px-4 text-base text-foreground placeholder:text-muted-foreground"
        {...input}
      />
    </View>
  );
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <View className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
      <Text accessibilityRole="alert" className="text-sm text-destructive">
        {message}
      </Text>
    </View>
  );
}

const toneDot = {
  connected: "bg-green-500",
  busy: "bg-amber-500",
  off: "bg-muted-foreground",
  error: "bg-destructive",
} as const;

export function StatusDot({ tone }: { tone: ConnectionStatus["tone"] }) {
  return <View className={cn("size-2.5 rounded-full", toneDot[tone])} />;
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-row items-center justify-between gap-4">
      <Text className="text-sm text-muted-foreground">{label}</Text>
      <Text
        className="shrink text-right text-sm text-foreground"
        numberOfLines={1}
        selectable
      >
        {value}
      </Text>
    </View>
  );
}
