/**
 * Fields a `tunnet://setup` link prefills:
 * `tunnet://setup?invite=<code>` for a Direct invite,
 * `tunnet://setup?url=<control URL>&token=<token>` for an organization.
 */
export type SetupPrefill = {
  readonly mode: "managed" | "direct";
  readonly inviteCode: string;
  readonly controlUrl: string;
  readonly token: string;
};

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export function setupPrefill(params: Params): SetupPrefill {
  const inviteCode = first(params.invite);
  return {
    mode: inviteCode ? "direct" : "managed",
    inviteCode,
    controlUrl: first(params.url),
    token: first(params.token),
  };
}
