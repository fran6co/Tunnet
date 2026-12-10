import { describe, expect, test } from "bun:test";

import { setupPrefill } from "@/lib/setup-link";

describe("setup links", () => {
  test("an invite selects the invite tab", () => {
    expect(setupPrefill({ invite: " tn_abc " })).toEqual({
      mode: "direct",
      inviteCode: "tn_abc",
      controlUrl: "",
      token: "",
    });
  });

  test("an organization link fills the URL and token", () => {
    const prefill = setupPrefill({
      url: "https://control.example.com",
      token: ["t1", "t2"],
    });
    expect(prefill.mode).toBe("managed");
    expect(prefill.controlUrl).toBe("https://control.example.com");
    expect(prefill.token).toBe("t1");
  });

  test("no parameters leave the form empty", () => {
    expect(setupPrefill({}).mode).toBe("managed");
  });
});
