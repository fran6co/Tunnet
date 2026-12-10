import {
  create,
  fromBinary,
  type MessageInitShape,
  toBinary,
} from "@bufbuild/protobuf";

import {
  CommandSchema,
  DataPlane,
  ErrorKind,
  Lifecycle,
  NativeResultSchema,
  type Snapshot,
  SnapshotSchema,
} from "@/generated/tunnet/agent_pb";

export function decodeRuntimeSnapshot(bytes: Uint8Array) {
  return fromBinary(SnapshotSchema, bytes);
}

/** Branch on `kind`; `message` is for display only. */
export class TunnetCommandError extends Error {
  constructor(
    readonly kind: ErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "TunnetCommandError";
  }
}

export function encodeCommand(
  op: MessageInitShape<typeof CommandSchema>["op"],
) {
  return toBinary(CommandSchema, create(CommandSchema, { op }));
}

export function expectOk(bytes: Uint8Array) {
  const result = fromBinary(NativeResultSchema, bytes);
  if (!result.ok) throw new TunnetCommandError(result.kind, result.message);
}

/** The VPN is starting or stopped, so the agent cannot take commands yet. */
export function isNotRunningYet(cause: unknown) {
  if (cause instanceof TunnetCommandError)
    return cause.kind === ErrorKind.STOPPED;
  return (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === "ERR_TUNNET_NOT_RUNNING"
  );
}

export type ConnectionStatus = {
  readonly label: string;
  readonly tone: "connected" | "busy" | "off" | "error";
};

export function connectionStatus(
  running: boolean,
  snapshot: Snapshot | null,
): ConnectionStatus {
  if (!running) return { label: "Disconnected", tone: "off" };
  switch (snapshot?.lifecycle) {
    case Lifecycle.RUNNING:
      return snapshot.dataPlane === DataPlane.UP
        ? { label: "Connected", tone: "connected" }
        : { label: "Connected, traffic paused", tone: "busy" };
    case Lifecycle.PENDING_APPROVAL:
      return { label: "Waiting for approval", tone: "busy" };
    case Lifecycle.FAILED:
      return {
        label: snapshot.error?.message || "Something went wrong",
        tone: "error",
      };
    case Lifecycle.STOPPING:
    case Lifecycle.STOPPED:
      return { label: "Disconnecting…", tone: "busy" };
    default:
      return { label: "Connecting…", tone: "busy" };
  }
}
