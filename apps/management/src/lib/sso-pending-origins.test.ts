import { expect, test } from "bun:test";
import { withTrustedSsoOrigins } from "./sso-pending-origins";

test("issuer origin is trusted only while the provider is being saved", async () => {
  const ctx = { trustedOrigins: ["https://dashboard.example.com"] };
  const seen = await withTrustedSsoOrigins(
    ctx,
    ["https://accounts.google.com/", null, "not a url"],
    async () => [...ctx.trustedOrigins],
  );
  expect(seen).toEqual([
    "https://dashboard.example.com",
    "https://accounts.google.com",
  ]);
  expect(ctx.trustedOrigins).toEqual(["https://dashboard.example.com"]);

  await expect(
    withTrustedSsoOrigins(ctx, ["https://idp.example.com"], async () => {
      throw new Error("register failed");
    }),
  ).rejects.toThrow("register failed");
  expect(ctx.trustedOrigins).toEqual(["https://dashboard.example.com"]);
});
