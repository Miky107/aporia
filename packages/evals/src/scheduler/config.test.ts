import { describe, expect, it } from "vitest";
import { DEFAULT_CONCURRENCY, DEFAULT_TIMEOUT_MS, schedulerFromEnv } from "./config";

describe("schedulerFromEnv", () => {
  it("defaults to 4 and DEFAULT_TIMEOUT_MS", () => {
    expect(DEFAULT_CONCURRENCY).toBe(4);
    expect(schedulerFromEnv({})).toEqual({ concurrency: 4, timeoutMs: DEFAULT_TIMEOUT_MS });
  });

  it("reads both variables", () => {
    expect(schedulerFromEnv({ APORIA_EVALS_CONCURRENCY: "8", APORIA_EVALS_TIMEOUT_MS: "1500" })).toEqual({ concurrency: 8, timeoutMs: 1500 });
  });

  it.each(["0", "-3", "1.5", "abc", "", "NaN", "Infinity"])("falls back for invalid value %j", (raw) => {
    expect(schedulerFromEnv({ APORIA_EVALS_CONCURRENCY: raw, APORIA_EVALS_TIMEOUT_MS: raw })).toEqual({
      concurrency: DEFAULT_CONCURRENCY,
      timeoutMs: DEFAULT_TIMEOUT_MS,
    });
  });

  it("falls back for undefined values", () => {
    expect(schedulerFromEnv({ APORIA_EVALS_CONCURRENCY: undefined }).concurrency).toBe(DEFAULT_CONCURRENCY);
  });

  it("parses each variable independently", () => {
    expect(schedulerFromEnv({ APORIA_EVALS_CONCURRENCY: "2", APORIA_EVALS_TIMEOUT_MS: "x" })).toEqual({ concurrency: 2, timeoutMs: DEFAULT_TIMEOUT_MS });
  });
});
