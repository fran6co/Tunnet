/**
 * Origins of SSO providers that are being saved right now.
 *
 * better-auth checks an OIDC issuer's discovery URL against `trustedOrigins`
 * before the provider row exists, and `trustedOrigins` only lists providers
 * already in the database. Without this, the first provider of an issuer can
 * never be registered ("Untrusted OIDC discovery URL"). The caller has already
 * passed the `sso:update` permission check, the same trust the origin gets
 * once the row is saved.
 */
export const pendingSsoOrigins = new Set<string>();

export async function withPendingSsoOrigins<T>(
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
    if (pendingSsoOrigins.has(origin)) continue;
    pendingSsoOrigins.add(origin);
    added.push(origin);
  }
  try {
    return await fn();
  } finally {
    for (const origin of added) pendingSsoOrigins.delete(origin);
  }
}
