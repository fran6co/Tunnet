import { expect, test } from "bun:test";
import {
  pendingSsoOrigins,
  withPendingSsoOrigins,
} from "./sso-pending-origins";

test("issuer origin is trusted only while the provider is being saved", async () => {
  const seen = await withPendingSsoOrigins(
    ["https://accounts.google.com", null, "not a url"],
    async () => [...pendingSsoOrigins],
  );
  expect(seen).toEqual(["https://accounts.google.com"]);
  expect(pendingSsoOrigins.size).toBe(0);

  await expect(
    withPendingSsoOrigins(["https://idp.example.com"], async () => {
      throw new Error("register failed");
    }),
  ).rejects.toThrow("register failed");
  expect(pendingSsoOrigins.size).toBe(0);
});
