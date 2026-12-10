import TunnetNative from "@tunnet-native/TunnetNativeModule";

import { encodeCommand, expectOk } from "@/lib/tunnet-runtime";

export async function joinNetwork(inviteCode: string) {
  expectOk(
    await TunnetNative.command(
      encodeCommand({ case: "join", value: { inviteCode } }),
    ),
  );
}

export async function enrollManaged(
  controlUrl: string,
  token: string,
  hostname: string,
) {
  expectOk(
    await TunnetNative.command(
      encodeCommand({ case: "enroll", value: { controlUrl, token, hostname } }),
    ),
  );
}
