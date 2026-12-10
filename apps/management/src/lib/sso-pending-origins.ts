/**
 * Trust the origins of an SSO provider while it is being saved.
 *
 * Server-side `auth.api` calls use the trusted origins better-auth computed
 * at startup, so an issuer that is not already in the database is rejected
 * before its provider row can be written ("Untrusted OIDC discovery URL"),
 * and a new provider can never be saved. The caller has already passed the
 * `sso:update` permission check, the same trust the origin gets once the row
 * is saved.
 */
// ponytail: concurrent server-side auth calls see these origins for the
// duration of the save; scope per request if that ever matters.
export async function withTrustedSsoOrigins<T>(
  ctx: { trustedOrigins: string[] },
  urls: (string | null | undefined)[],
  fn: () => Promise<T>,
): Promise<T> {
  const added: string[] = [];
  for (const url of urls) {
    if (!url) continue;
    let origin: string;
    try {
      origin = new URL(url).origin;
    } catch {
      continue;
    }
    if (ctx.trustedOrigins.includes(origin) || added.includes(origin)) continue;
    added.push(origin);
  }
  ctx.trustedOrigins.push(...added);
  try {
    return await fn();
  } finally {
    ctx.trustedOrigins = ctx.trustedOrigins.filter((o) => !added.includes(o));
  }
}
