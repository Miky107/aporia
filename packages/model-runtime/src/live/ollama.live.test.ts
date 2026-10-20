import { describe, expect, it } from "vitest";
import type { ModelRequest } from "../domain/request.js";
import { ollamaCatalog } from "../testing/index.js";
import { LIVE, providerOf, streamOnce } from "./live-support.js";

const MODEL = process.env["OLLAMA_MODEL"] ?? "deepseek-v4.1-flash:cloud";
const catalog = ollamaCatalog({ baseUrl: "http://localhost:11434/v1", cloudModel: MODEL });

const ANSWER_SCHEMA = {
  type: "object",
  properties: { answer: { type: "string" }, confidence: { type: "number" } },
  required: ["answer", "confidence"],
  additionalProperties: false,
} as const;

const base: ModelRequest = {
  model: { modelId: "ollama.cloud", providerModelId: MODEL },
  system: [{ text: "You answer briefly.", cache: false }],
  messages: [{ role: "user", text: "What is 17 * 23? Reply with the number and one short sentence." }],
  output: { kind: "text" },
  maxOutputTokens: 1024,
  reasoning: "off",
};

describe.skipIf(!LIVE)("ollama openai-compatible (live)", () => {
  it("reasoning 'off' sends reasoning_effort 'none' and the model does not think (pending live run)", async () => {
    const out = await streamOnce(providerOf(catalog, "ollama", "ollama-think-off"), base);
    expect(out.events.at(-1)).toEqual({ type: "finish", reason: "stop" });
    expect(out.text.length).toBeGreaterThan(0);
    expect(out.text).not.toMatch(/<\/?think>/);
    expect(out.reasoningChars).toBe(0);
    expect(out.reasoningTokens).toBeLessThanOrEqual(8);
  }, 180_000);

  it("forced-tool yields valid JSON via json-delta while thinking is on (pending live run)", async () => {
    const req: ModelRequest = {
      ...base,
      reasoning: "default",
      output: { kind: "json", strategy: "forced-tool", name: "Answer", schema: ANSWER_SCHEMA },
      maxOutputTokens: 4096,
    };
    const out = await streamOnce(providerOf(catalog, "ollama", "ollama-forced-tool"), req);
    expect(out.events.at(-1)).toEqual({ type: "finish", reason: "stop" });
    expect(out.text).toBe("");
    const parsed: unknown = JSON.parse(out.json);
    expect(parsed).toMatchObject({ answer: expect.any(String) as string });
  }, 180_000);
});
