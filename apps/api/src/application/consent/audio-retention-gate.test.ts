import { describe, expect, it } from "vitest";
import { createMemoryConsentPolicy } from "../../infrastructure/memory/consent-policy.js";
import {
  CURRENT_CONSENT_POLICY_VERSION,
  type ConsentChange,
  type ConsentPolicy,
} from "../../ports/consent.js";
import { createAudioRetentionGate } from "./audio-retention-gate.js";

const clock = { now: () => new Date("2026-10-20T00:00:00Z") };

function voice(granted: boolean): ConsentChange {
  return {
    purpose: "voice_audio_retention",
    granted,
    policyVersion: CURRENT_CONSENT_POLICY_VERSION,
  };
}

describe("createAudioRetentionGate", () => {
  it("refuses storage for a learner who never answered", async () => {
    expect(
      await createAudioRetentionGate(createMemoryConsentPolicy(clock)).allowStore("learner-1"),
    ).toBe(false);
  });

  it("allows storage only while the latest answer grants voice_audio_retention", async () => {
    const policy = createMemoryConsentPolicy(clock);
    const gate = createAudioRetentionGate(policy);
    await policy.record("learner-1", voice(true));
    expect(await gate.allowStore("learner-1")).toBe(true);
    await policy.record("learner-1", voice(false));
    expect(await gate.allowStore("learner-1")).toBe(false);
  });

  it("does not treat a trace_content grant as permission to store audio", async () => {
    const policy = createMemoryConsentPolicy(clock);
    await policy.record("learner-1", {
      purpose: "trace_content",
      granted: true,
      policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    });
    expect(await createAudioRetentionGate(policy).allowStore("learner-1")).toBe(false);
  });

  it("rejects when consent cannot be read, so nothing is stored", async () => {
    const broken: ConsentPolicy = {
      latest: () => Promise.reject(new Error("db down")),
      record: () => Promise.reject(new Error("unused")),
    };
    await expect(createAudioRetentionGate(broken).allowStore("learner-1")).rejects.toThrow(
      "db down",
    );
  });
});
