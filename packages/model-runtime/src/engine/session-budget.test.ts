import { describe, expect, it } from "vitest";
import { ZERO_USAGE } from "../domain/usage.js";
import { textAttempt } from "../testing/index.js";
import { createHarness, ctxOf, textTask } from "./test-fixtures.js";

const OK = textAttempt(["fine"]);
const ONE_USD = 1_000_000;

const cloudCtx = (sessionId: string) =>
  ctxOf({
    sessionId,
    tenancy: {
      mode: "cloud",
      privacy: "cloud",
      budget: { limitMicroUsd: ONE_USD, spentMicroUsd: 0, reservedMicroUsd: 0 },
    },
  });

describe("session budget reads the ledger", () => {
  it("refuses a call before any attempt once the session's recorded spend is over the limit", async () => {
    const h = createHarness({ scripts: { pa: [OK], pb: [OK] } });
    await h.ledger.record({
      invocationId: "prior",
      sessionId: "s1",
      attemptN: 1,
      modelId: "A1",
      usage: ZERO_USAGE,
      costMicroUsd: 2 * ONE_USD,
    });
    const result = await h.run(textTask(), cloudCtx("s1"));
    expect(!result.ok && result.error.kind).toBe("budget_exhausted");
    expect(h.providers.pa.calls + h.providers.pb.calls).toBe(0);
  });

  it("does not count another session's spend against this session", async () => {
    const h = createHarness({ scripts: { pa: [OK] } });
    await h.ledger.record({
      invocationId: "other",
      sessionId: "s2",
      attemptN: 1,
      modelId: "A1",
      usage: ZERO_USAGE,
      costMicroUsd: 2 * ONE_USD,
    });
    const result = await h.run(textTask(), cloudCtx("s1"));
    expect(result.ok).toBe(true);
  });
});
