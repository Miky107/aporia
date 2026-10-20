import { describe, expect, it } from "vitest";
import type { ModelRequest } from "../domain/request.js";
import { estimateInputTokens } from "./estimate.js";

const base: ModelRequest = {
  model: { modelId: "m", providerModelId: "pm" },
  system: [{ text: "abcdef", cache: true }],
  messages: [{ role: "user", text: "ghi" }],
  output: { kind: "text" },
  maxOutputTokens: 10,
  reasoning: "off",
};

describe("estimateInputTokens", () => {
  it("counts system and message characters, rounding up", () => {
    expect(estimateInputTokens(base, 3)).toBe(3);
    expect(estimateInputTokens(base, 2)).toBe(5);
    expect(estimateInputTokens(base, 1)).toBe(9);
  });

  it("includes the serialized JSON schema for json output", () => {
    const schema = { type: "object" };
    const req: ModelRequest = { ...base, output: { kind: "json", strategy: "prompted", name: "n", schema } };
    expect(estimateInputTokens(req, 1)).toBe(9 + JSON.stringify(schema).length);
  });

  it("returns 0 for an empty request", () => {
    expect(estimateInputTokens({ ...base, system: [], messages: [] }, 3)).toBe(0);
  });

  it("is pessimistic: fewer chars per token gives a higher estimate", () => {
    expect(estimateInputTokens(base, 2)).toBeGreaterThan(estimateInputTokens(base, 4));
  });
});
