import { describe, expect, it } from "vitest";
import { CURRENT_CONSENT_POLICY_VERSION, type ConsentChange } from "../../ports/consent.js";
import { createMemoryConsentPolicy } from "./consent-policy.js";

const clock = { now: () => new Date("2026-10-20T00:00:00Z") };
const traceGrant: ConsentChange = {
  purpose: "trace_content",
  granted: true,
  policyVersion: CURRENT_CONSENT_POLICY_VERSION,
};

describe("createMemoryConsentPolicy", () => {
  it("returns an empty list for a learner who never answered", async () => {
    expect(await createMemoryConsentPolicy(clock).latest("learner-1")).toEqual([]);
  });

  it("keeps the latest answer per purpose, sorted by purpose", async () => {
    const policy = createMemoryConsentPolicy(clock);
    await policy.record("learner-1", traceGrant);
    await policy.record("learner-1", {
      purpose: "product_email",
      granted: false,
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    });
    await policy.record("learner-1", { ...traceGrant, granted: false });
    expect(await policy.latest("learner-1")).toEqual([
      {
        purpose: "product_email",
        granted: false,
        policyVersion: CURRENT_CONSENT_POLICY_VERSION,
        recordedAt: clock.now(),
      },
      {
        purpose: "trace_content",
        granted: false,
        policyVersion: CURRENT_CONSENT_POLICY_VERSION,
        recordedAt: clock.now(),
      },
    ]);
  });

  it("keeps each learner's answers apart", async () => {
    const policy = createMemoryConsentPolicy(clock);
    await policy.record("learner-1", traceGrant);
    expect(await policy.latest("learner-2")).toEqual([]);
  });
});
