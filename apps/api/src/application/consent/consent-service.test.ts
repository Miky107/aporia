import { describe, expect, it } from "vitest";
import { createMemoryConsentPolicy } from "../../infrastructure/memory/consent-policy.js";
import { CURRENT_CONSENT_POLICY_VERSION } from "../../ports/consent.js";
import { createConsentService } from "./consent-service.js";

const clock = { now: () => new Date("2026-10-20T00:00:00Z") };

describe("createConsentService", () => {
  it("returns the state a purpose was last set to, with an ISO date", async () => {
    const service = createConsentService(createMemoryConsentPolicy(clock));
    const state = await service.set("learner-1", {
      purpose: "trace_content",
      granted: true,
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    });
    expect(state).toEqual({
      purpose: "trace_content",
      granted: true,
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
      recordedAt: "2026-10-20T00:00:00.000Z",
    });
    expect(await service.list("learner-1")).toEqual({ items: [state], policyVersion: 1 });
  });

  it("lists nothing for a learner who has answered no purpose", async () => {
    expect(await createConsentService(createMemoryConsentPolicy(clock)).list("learner-1")).toEqual({
      items: [],
      policyVersion: 1,
    });
  });

  it("refuses a policy version this build does not know", async () => {
    const service = createConsentService(createMemoryConsentPolicy(clock));
    const unknown = CURRENT_CONSENT_POLICY_VERSION + 1;
    await expect(
      service.set("learner-1", { purpose: "trace_content", granted: true, policyVersion: unknown }),
    ).rejects.toThrow(`policy version ${String(unknown)} is not known to this server`);
  });
});
