import { describe, expect, it } from "vitest";
import { RETRY_BASE_MS, RETRY_CAP_MS, retryDelayMs } from "./backoff.js";

describe("retryDelayMs", () => {
  it("waits between half and all of the first ceiling", () => {
    expect(retryDelayMs(1, () => 0)).toBe(RETRY_BASE_MS / 2);
    expect(retryDelayMs(1, () => 1)).toBe(RETRY_BASE_MS);
  });

  it("doubles the ceiling for each further attempt", () => {
    expect(retryDelayMs(3, () => 0.5)).toBe(3_000);
  });

  it("never exceeds the cap, however many attempts failed", () => {
    expect(retryDelayMs(100, () => 1)).toBe(RETRY_CAP_MS);
    expect(retryDelayMs(100, () => 0)).toBe(RETRY_CAP_MS / 2);
  });
});
