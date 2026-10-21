import { describe, expect, it } from "vitest";
import { createFailureTracker, DEFAULT_LOCKOUT_POLICY } from "./lockout.js";

const T0 = 1_000_000;

function failMany(
  tracker: ReturnType<typeof createFailureTracker>,
  key: string,
  times: number,
): number {
  let last = 0;
  for (let i = 0; i < times; i += 1) last = tracker.recordFailure(key, T0);
  return last;
}

describe("failure tracker", () => {
  it("tolerates failures below the threshold", () => {
    const tracker = createFailureTracker();
    expect(failMany(tracker, "account:ana", 4)).toBe(0);
    expect(tracker.check("account:ana", T0)).toBeUndefined();
  });

  it("locks on the fifth failure and doubles the lock on each later failure", () => {
    const tracker = createFailureTracker();
    expect(failMany(tracker, "account:ana", 5)).toBe(30_000);
    expect(tracker.check("account:ana", T0)).toBe(30_000);
    expect(tracker.recordFailure("account:ana", T0)).toBe(60_000);
  });

  it("caps the lock at the maximum", () => {
    const tracker = createFailureTracker();
    expect(failMany(tracker, "ip:1", 30)).toBe(DEFAULT_LOCKOUT_POLICY.maxMs);
  });

  it("releases the key when the lock expires", () => {
    const tracker = createFailureTracker();
    failMany(tracker, "account:ana", 5);
    expect(tracker.check("account:ana", T0 + 30_000)).toBeUndefined();
  });

  it("clears the key on reset", () => {
    const tracker = createFailureTracker();
    failMany(tracker, "account:ana", 5);
    tracker.reset("account:ana");
    expect(tracker.check("account:ana", T0)).toBeUndefined();
    expect(tracker.recordFailure("account:ana", T0)).toBe(0);
  });

  it("evicts the oldest key when the bound is reached", () => {
    const tracker = createFailureTracker({
      threshold: 1,
      baseMs: 1000,
      maxMs: 1000,
      maxEntries: 2,
    });
    tracker.recordFailure("a", T0);
    tracker.recordFailure("b", T0);
    tracker.recordFailure("c", T0);
    expect(tracker.check("a", T0)).toBeUndefined();
    expect(tracker.check("c", T0)).toBe(1000);
  });
});
