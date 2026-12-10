import type { MessageInitShape } from "@bufbuild/protobuf";
import TunnetNative from "@tunnet-native/TunnetNativeModule";

import type { CommandSchema } from "@/generated/tunnet/agent_pb";
import { encodeCommand, expectOk, isNotRunningYet } from "@/lib/tunnet-runtime";

/** Ask for every permission the VPN needs, then start it. */
export async function turnOn() {
  await TunnetNative.requestNotificationPermission();
  await TunnetNative.requestLocalNetworkPermission();
  if (!(await TunnetNative.requestVpnPermission())) {
    throw new Error("Tunnet needs permission to add a VPN configuration.");
  }
  await TunnetNative.start();
}

export function turnOff() {
  return TunnetNative.stop();
}

/** The agent takes a moment to answer after the VPN starts. */
async function send(op: MessageInitShape<typeof CommandSchema>["op"]) {
  for (let attempt = 0; ; attempt++) {
    try {
      expectOk(await TunnetNative.command(encodeCommand(op)));
      return;
    } catch (cause) {
      if (attempt >= 50 || !isNotRunningYet(cause)) throw cause;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
}

export function joinNetwork(inviteCode: string, hostname = "") {
  return send({ case: "join", value: { inviteCode, hostname } });
}

export function enrollManaged(
  controlUrl: string,
  token: string,
  hostname: string,
) {
  return send({ case: "enroll", value: { controlUrl, token, hostname } });
}

/** Leave every network and delete this device's identity. */
export function resetDevice() {
  return send({ case: "reset", value: {} });
}
