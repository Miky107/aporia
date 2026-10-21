import { describe, expect, it } from "vitest";
import { CURRENT_CONSENT_POLICY_VERSION, isGranted, type ConsentEvent } from "./consent.js";

const recordedAt = new Date("2026-10-20T00:00:00Z");

function event(overrides: Partial<ConsentEvent>): ConsentEvent {
  return {
    purpose: "trace_content",
    granted: true,
    policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    recordedAt,
    ...overrides,
  };
}

describe("isGranted", () => {
  it("fails closed when the learner never answered the purpose", () => {
    expect(isGranted([], "trace_content")).toBe(false);
    expect(isGranted([event({ purpose: "product_email" })], "trace_content")).toBe(false);
  });

  it("grants only while the latest answer for the purpose is a grant", () => {
    expect(isGranted([event({ granted: true })], "trace_content")).toBe(true);
    expect(isGranted([event({ granted: false })], "trace_content")).toBe(false);
  });

  it("ignores a grant recorded under a policy version below the required one", () => {
    expect(isGranted([event({ policyVersion: 0 })], "trace_content")).toBe(false);
  });
});
