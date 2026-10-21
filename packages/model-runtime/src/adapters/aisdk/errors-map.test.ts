import { APICallError, LoadAPIKeyError } from "@ai-sdk/provider";
import { describe, expect, it } from "vitest";
import type { ErrorKind } from "../../domain/errors.js";
import { classifyError } from "./errors-map.js";

const apiError = (
  statusCode: number | undefined,
  message = "boom",
  extra: { body?: string; headers?: Record<string, string> } = {},
): APICallError =>
  new APICallError({
    message,
    url: "http://x",
    requestBodyValues: {},
    ...(statusCode === undefined ? {} : { statusCode }),
    ...(extra.body === undefined ? {} : { responseBody: extra.body }),
    ...(extra.headers === undefined ? {} : { responseHeaders: extra.headers }),
  });

const STATUS_TABLE: readonly (readonly [number, ErrorKind, boolean])[] = [
  [401, "auth", false],
  [403, "auth", false],
  [402, "quota", false],
  [408, "timeout", true],
  [413, "context_overflow", false],
  [429, "rate_limit", true],
  [503, "overloaded", true],
  [529, "overloaded", true],
  [400, "invalid_request", false],
  [422, "invalid_request", false],
  [500, "server", true],
  [502, "server", true],
  [504, "server", true],
  [404, "invalid_request", false],
];

describe("classifyError status table", () => {
  it.each(STATUS_TABLE)("status %i -> %s (retryable %s)", (status, kind, retryable) => {
    const e = classifyError(apiError(status));
    expect(e).toMatchObject({ kind, retryable, status });
  });
});

const NEEDLE_TABLE: readonly (readonly [string, ErrorKind])[] = [
  ["This model's maximum context length is 8k", "context_overflow"],
  ["exceeds the context window", "context_overflow"],
  ["too many tokens", "context_overflow"],
  ["prompt is too long", "context_overflow"],
  ["Overloaded", "overloaded"],
  ["rate_limit_exceeded", "rate_limit"],
  ["Rate limit hit", "rate_limit"],
  ["insufficient_quota", "quota"],
  ["Your credit balance is too low", "quota"],
  ["ECONNRESET", "network"],
  ["fetch failed", "network"],
  ["ETIMEDOUT", "timeout"],
  ["socket hang up", "network"],
];

describe("classifyError needles", () => {
  it.each(NEEDLE_TABLE)("plain error %j -> %s", (message, kind) => {
    expect(classifyError(new Error(message)).kind).toBe(kind);
  });

  it("falls back to server for unknown errors, strings and unserializable values", () => {
    expect(classifyError(new Error("mystery")).kind).toBe("server");
    expect(classifyError("plain string")).toMatchObject({
      kind: "server",
      message: "plain string",
    });
    expect(classifyError({ a: 1 }).message).toBe('{"a":1}');
    const cyclic: Record<string, unknown> = {};
    cyclic["self"] = cyclic;
    expect(classifyError(cyclic).message).toBe("unknown error");
  });

  it("context-overflow needles in the body override the status code", () => {
    const e = classifyError(apiError(400, "bad", { body: "prompt is too long: 300000 tokens" }));
    expect(e).toMatchObject({ kind: "context_overflow", retryable: false, status: 400 });
  });

  it("a status-less API error uses the needle, else network", () => {
    expect(classifyError(apiError(undefined, "Cannot connect")).kind).toBe("network");
    expect(classifyError(apiError(undefined, "rate limit")).kind).toBe("rate_limit");
    expect(classifyError(apiError(undefined)).status).toBeUndefined();
  });

  it("non-context needles do not override an explicit status", () => {
    expect(classifyError(apiError(401, "rate limit")).kind).toBe("auth");
  });
});

describe("classifyError retry-after and abort", () => {
  it("retry-after seconds are converted to ms; retry-after-ms wins", () => {
    expect(
      classifyError(apiError(429, "x", { headers: { "retry-after": "2" } })).retryAfterMs,
    ).toBe(2000);
    expect(
      classifyError(apiError(429, "x", { headers: { "retry-after": "1.5" } })).retryAfterMs,
    ).toBe(1500);
    expect(
      classifyError(
        apiError(429, "x", { headers: { "retry-after-ms": "250", "retry-after": "9" } }),
      ).retryAfterMs,
    ).toBe(250);
  });

  it("ignores invalid or negative retry-after values", () => {
    expect(
      classifyError(apiError(429, "x", { headers: { "retry-after": "Wed, 21 Oct" } })).retryAfterMs,
    ).toBeUndefined();
    expect(
      classifyError(apiError(429, "x", { headers: { "retry-after": "-3" } })).retryAfterMs,
    ).toBeUndefined();
    expect(classifyError(apiError(429)).retryAfterMs).toBeUndefined();
  });

  it("aborted signal or AbortError classify as aborted, non-retryable", () => {
    const controller = new AbortController();
    controller.abort();
    expect(classifyError(new Error("whatever"), controller.signal)).toMatchObject({
      kind: "aborted",
      retryable: false,
    });
    const abortError = Object.assign(new Error("x"), { name: "AbortError" });
    expect(classifyError(abortError).kind).toBe("aborted");
  });

  it("a missing API key classifies as auth, non-retryable", () => {
    const missing = new LoadAPIKeyError({ message: "Anthropic API key is missing." });
    expect(classifyError(missing)).toMatchObject({ kind: "auth", retryable: false });
  });
});
