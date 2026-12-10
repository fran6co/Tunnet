import { describe, expect, test } from "bun:test";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";

import {
  CommandSchema,
  DataPlane,
  ErrorKind,
  Lifecycle,
  NativeResultSchema,
  NetworkSchema,
  SnapshotSchema,
} from "@/generated/tunnet/agent_pb";
import {
  decodeRuntimeSnapshot,
  encodeCommand,
  expectOk,
  TunnetCommandError,
} from "@/lib/tunnet-runtime";

describe("decodeRuntimeSnapshot", () => {
  test("decodes the canonical protobuf wire format", () => {
    const snapshot = create(SnapshotSchema, {
      lifecycle: Lifecycle.RUNNING,
      dataPlane: DataPlane.UP,
      hostname: "test-device",
      networks: [
        create(NetworkSchema, {
          networkId: "network-id",
          networkName: "test-network",
          ip: "10.9.0.2",
        }),
      ],
    });

    const decoded = decodeRuntimeSnapshot(toBinary(SnapshotSchema, snapshot));

    expect(decoded.lifecycle).toBe(Lifecycle.RUNNING);
    expect(decoded.dataPlane).toBe(DataPlane.UP);
    expect(decoded.hostname).toBe("test-device");
    expect(decoded.networks[0]?.networkId).toBe("network-id");
  });
});

describe("commands", () => {
  test("a join encodes as Command.join", () => {
    const bytes = encodeCommand({ case: "join", value: { inviteCode: "abc" } });

    const decoded = fromBinary(CommandSchema, bytes);
    if (decoded.op.case !== "join") throw new Error("expected join");
    expect(decoded.op.value.inviteCode).toBe("abc");
  });

  test("an enrollment encodes as Command.enroll", () => {
    const bytes = encodeCommand({
      case: "enroll",
      value: { controlUrl: "https://control.example", token: "t" },
    });

    const decoded = fromBinary(CommandSchema, bytes);
    if (decoded.op.case !== "enroll") throw new Error("expected enroll");
    expect(decoded.op.value.controlUrl).toBe("https://control.example");
    expect(decoded.op.value.token).toBe("t");
  });

  test("a failed result throws with its error kind", () => {
    const failed = toBinary(
      NativeResultSchema,
      create(NativeResultSchema, {
        kind: ErrorKind.ALREADY_JOINED,
        message: "already in a network",
      }),
    );

    expect(() => expectOk(failed)).toThrow(TunnetCommandError);
    try {
      expectOk(failed);
    } catch (cause) {
      expect((cause as TunnetCommandError).kind).toBe(ErrorKind.ALREADY_JOINED);
    }
    expectOk(
      toBinary(NativeResultSchema, create(NativeResultSchema, { ok: true })),
    );
  });
});
