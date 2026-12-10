import type { TunnetRuntimeSnapshotEvent } from "@tunnet-native/TunnetNative.types";
import TunnetNative from "@tunnet-native/TunnetNativeModule";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AppState } from "react-native";

import { Mode, type Snapshot } from "@/generated/tunnet/agent_pb";
import {
  clearMembership,
  loadMembership,
  type Membership,
  saveMembership,
} from "@/lib/membership";
import { decodeRuntimeSnapshot } from "@/lib/tunnet-runtime";

type TunnetState = {
  /** Latest agent snapshot. Stale while `running` is false. */
  readonly snapshot: Snapshot | null;
  /** The VPN, and with it the agent, is up. */
  readonly running: boolean;
  readonly membership: Membership | null;
  refresh(): Promise<void>;
  forget(): void;
};

const TunnetContext = createContext<TunnetState | null>(null);

export function TunnetProvider({ children }: { children: ReactNode }) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [running, setRunning] = useState(false);
  const [membership, setMembership] = useState(loadMembership);

  const refresh = useCallback(async () => {
    const state = await TunnetNative.getPlatformState();
    setRunning(state.serviceRunning);
  }, []);

  const forget = useCallback(() => {
    clearMembership();
    setMembership(null);
    setSnapshot(null);
  }, []);

  useEffect(() => {
    const subscription = TunnetNative.addListener(
      "onRuntimeSnapshot",
      (event: TunnetRuntimeSnapshotEvent) => {
        const next = decodeRuntimeSnapshot(event.snapshot);
        setSnapshot(next);
        const network = next.networks[0];
        if (!network) return;
        setMembership((current) => {
          const remembered = {
            networkName: network.networkName,
            managed: next.mode === Mode.MANAGED,
          };
          if (
            current?.networkName === remembered.networkName &&
            current.managed === remembered.managed
          ) {
            return current;
          }
          saveMembership(remembered);
          return remembered;
        });
      },
    );
    return () => subscription.remove();
  }, []);

  // The VPN can be switched off from system settings, so poll while visible.
  useEffect(() => {
    void refresh();
    let timer = setInterval(() => void refresh(), 3000);
    const appState = AppState.addEventListener("change", (next) => {
      clearInterval(timer);
      if (next === "active") {
        void refresh();
        timer = setInterval(() => void refresh(), 3000);
      }
    });
    return () => {
      clearInterval(timer);
      appState.remove();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({ snapshot, running, membership, refresh, forget }),
    [snapshot, running, membership, refresh, forget],
  );
  return (
    <TunnetContext.Provider value={value}>{children}</TunnetContext.Provider>
  );
}

export function useTunnet() {
  const state = useContext(TunnetContext);
  if (!state) throw new Error("useTunnet outside TunnetProvider");
  return state;
}
