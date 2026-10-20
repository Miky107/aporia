import { TURN_LIMITS } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { scaledTurnLimits } from "./limits.js";

describe("scaledTurnLimits", () => {
  it("keeps the authored limits at scale 1", () => {
    expect(scaledTurnLimits(1)).toEqual({ deadlineMs: TURN_LIMITS.deadlineMs, hardAbortMs: TURN_LIMITS.hardAbortMs });
  });

  it("stretches both wall-clock deadlines and keeps the hard abort after the soft deadline", () => {
    const limits = scaledTurnLimits(5);
    expect(limits).toEqual({ deadlineMs: TURN_LIMITS.deadlineMs * 5, hardAbortMs: TURN_LIMITS.hardAbortMs * 5 });
    expect(limits.hardAbortMs).toBeGreaterThanOrEqual(limits.deadlineMs ?? 0);
  });

  it("leaves UI holds and the call budget alone", () => {
    expect(Object.keys(scaledTurnLimits(5)).sort()).toEqual(["deadlineMs", "hardAbortMs"]);
  });
});
