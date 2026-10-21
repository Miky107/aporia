import { describe, expect, it } from "vitest";
import { ZERO_USAGE } from "../domain/usage.js";
import type { LedgerEntry } from "../ports/stores.js";
import { createMemoryLedger } from "./ledger.js";

const entry = (
  invocationId: string,
  attemptN: number,
  costMicroUsd: number,
  sessionId = "s1",
): LedgerEntry => ({
  invocationId,
  sessionId,
  attemptN,
  modelId: "m",
  usage: ZERO_USAGE,
  costMicroUsd,
});

describe("memory ledger", () => {
  it("starts empty", () => {
    const ledger = createMemoryLedger();
    expect(ledger.entries()).toEqual([]);
    expect(ledger.totalMicroUsd()).toBe(0);
  });

  it("sums distinct attempts and invocations", async () => {
    const ledger = createMemoryLedger();
    await ledger.record(entry("i1", 1, 10));
    await ledger.record(entry("i1", 2, 20));
    await ledger.record(entry("i2", 1, 5));
    expect(ledger.entries()).toHaveLength(3);
    expect(ledger.totalMicroUsd()).toBe(35);
  });

  it("is idempotent on (invocationId, attemptN): re-recording never double counts", async () => {
    const ledger = createMemoryLedger();
    await ledger.record(entry("i1", 1, 10));
    await ledger.record(entry("i1", 1, 10));
    await ledger.record(entry("i1", 1, 10));
    expect(ledger.entries()).toHaveLength(1);
    expect(ledger.totalMicroUsd()).toBe(10);
  });

  it("keeps the latest row for a repeated key", async () => {
    const ledger = createMemoryLedger();
    await ledger.record(entry("i1", 1, 10));
    await ledger.record(entry("i1", 1, 12));
    expect(ledger.totalMicroUsd()).toBe(12);
    expect(await ledger.spentMicroUsd("s1")).toBe(12);
  });

  it("totals spend per session and follows a replaced row", async () => {
    const ledger = createMemoryLedger();
    await ledger.record(entry("i1", 1, 10, "a"));
    await ledger.record(entry("i2", 1, 7, "b"));
    await ledger.record(entry("i1", 1, 4, "a"));
    expect(await ledger.spentMicroUsd("a")).toBe(4);
    expect(await ledger.spentMicroUsd("b")).toBe(7);
    expect(await ledger.spentMicroUsd("unseen")).toBe(0);
  });

  it("does not confuse keys that concatenate similarly", async () => {
    const ledger = createMemoryLedger();
    await ledger.record(entry("a", 11, 1));
    await ledger.record(entry("a1", 1, 2));
    expect(ledger.entries()).toHaveLength(2);
  });
});
