import TunnetNative from "@tunnet-native/TunnetNativeModule";

import { encodeCommand, expectOk } from "@/lib/tunnet-runtime";

export async function joinNetwork(inviteCode: string) {
  expectOk(
    await TunnetNative.command(
      encodeCommand({ case: "join", value: { inviteCode } }),
    ),
  );
}
