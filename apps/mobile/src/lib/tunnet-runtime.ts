import {
  create,
  fromBinary,
  type MessageInitShape,
  toBinary,
} from "@bufbuild/protobuf";

import {
  CommandSchema,
  type ErrorKind,
  NativeResultSchema,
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
