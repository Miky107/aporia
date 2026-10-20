import { describe, expect, it } from "vitest";
import { errorOf } from "../testing/index.js";
import { decideRetry, type RetryInput } from "./retry.js";

const base = (over: Partial<RetryInput> = {}): RetryInput => ({
  error: errorOf("server"),
  retriesUsed: 0,
  remainingMs: 10_000,
  p50FirstTokenMs: 300,
  defaultBackoffMs: 250,
  ...over,
});

describe("decideRetry", () => {
  it("retries a retryable error with the default backoff", () => {
    expect(decideRetry(base())).toEqual({ retry: true, delayMs: 250 });
  });

  it("honors retryAfterMs", () => {
    expect(decideRetry(base({ error: errorOf("rate_limit", { retryAfterMs: 1200 }) }))).toEqual({ retry: true, delayMs: 1200 });
  });

  it.each(["stall", "context_overflow", "auth", "quota", "invalid_request", "refusal", "aborted"] as const)("never retries %s", (kind) => {
    expect(decideRetry(base({ error: errorOf(kind) }))).toEqual({ retry: false });
  });

  it("allows only one transport retry", () => {
    expect(decideRetry(base({ retriesUsed: 1 }))).toEqual({ retry: false });
  });

  it("requires room for a first token after the wait (strict)", () => {
    expect(decideRetry(base({ remainingMs: 550 }))).toEqual({ retry: false });
    expect(decideRetry(base({ remainingMs: 551 }))).toEqual({ retry: true, delayMs: 250 });
  });

  it("never lets retryAfterMs cross the deadline", () => {
    const error = errorOf("overloaded", { retryAfterMs: 9000 });
    expect(decideRetry(base({ error, remainingMs: 9200 }))).toEqual({ retry: false });
  });
});
