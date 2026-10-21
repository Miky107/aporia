import { describe, expect, it } from "vitest";
import { attemptAttributes, type AttemptSpanInput } from "./attributes.js";

const attempt = (over: Partial<AttemptSpanInput> = {}): AttemptSpanInput => ({
  provider: "anthropic",
  requestModel: "claude-haiku-5-5",
  inputTokens: 1200,
  outputTokens: 80,
  cacheReadTokens: 900,
  cacheWriteTokens: 300,
  finish: "stop",
  strategy: "json-schema-strict",
  costMicroUsd: 1500,
  committed: true,
  ...over,
});

describe("attemptAttributes", () => {
  it("reports input, output, cache read and cache write tokens and cost per attempt", () => {
    expect(attemptAttributes(attempt())).toMatchObject({
      "gen_ai.usage.input_tokens": 1200,
      "gen_ai.usage.output_tokens": 80,
      "aporia.cache_read_tokens": 900,
      "aporia.cache_write_tokens": 300,
      "aporia.cost_micro_usd": 1500,
    });
  });

  it("reports zero cache tokens when the provider does not cache", () => {
    expect(attemptAttributes(attempt({ cacheReadTokens: 0, cacheWriteTokens: 0 }))).toMatchObject({
      "aporia.cache_read_tokens": 0,
      "aporia.cache_write_tokens": 0,
    });
  });
});
