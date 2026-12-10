import TunnetNative from "@tunnet-native/TunnetNativeModule";

import { encodeCommand, expectOk } from "@/lib/tunnet-runtime";

export async function joinNetwork(inviteCode: string, hostname = "") {
  expectOk(
    await TunnetNative.command(
      encodeCommand({ case: "join", value: { inviteCode, hostname } }),
    ),
  );
}

/** Leave every network and delete this device's identity. */
export async function resetDevice() {
  expectOk(
    await TunnetNative.command(encodeCommand({ case: "reset", value: {} })),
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
