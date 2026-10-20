import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { describe, expect, it } from "vitest";
import type { ProviderEvent } from "../../domain/events.js";
import { createStreamMapper, mapUsage, type MapConfig } from "./stream-map.js";
import { finishPart, usageOf } from "./test-fixtures.js";

const signal = new AbortController().signal;
const cfg = (over: Partial<MapConfig> = {}): MapConfig => ({ jsonSource: "none", toolName: undefined, inlineThinkTags: false, ...over });

function mapAll(config: MapConfig, parts: readonly LanguageModelV4StreamPart[]): ProviderEvent[] {
  const m = createStreamMapper(config, signal);
  return [...parts.flatMap((p) => [...m.map(p)]), ...m.end()];
}

describe("stream part -> ProviderEvent", () => {
  it("text-delta -> text-delta (none) or json-delta (text json source); empty is dropped", () => {
    const part: LanguageModelV4StreamPart = { type: "text-delta", id: "1", delta: "hi" };
    expect(mapAll(cfg(), [part])).toEqual([{ type: "text-delta", text: "hi" }]);
    expect(mapAll(cfg({ jsonSource: "text" }), [part])).toEqual([{ type: "json-delta", text: "hi" }]);
    expect(mapAll(cfg(), [{ type: "text-delta", id: "1", delta: "" }])).toEqual([]);
  });

  it("text is ignored when the JSON arrives through a forced tool", () => {
    expect(mapAll(cfg({ jsonSource: "tool" }), [{ type: "text-delta", id: "1", delta: "chatter" }])).toEqual([]);
  });

  it("reasoning-delta -> chars; empty dropped", () => {
    expect(mapAll(cfg(), [{ type: "reasoning-delta", id: "r", delta: "abcd" }])).toEqual([{ type: "reasoning-delta", chars: 4 }]);
    expect(mapAll(cfg(), [{ type: "reasoning-delta", id: "r", delta: "" }])).toEqual([]);
  });

  it("response-metadata -> a single start event", () => {
    const meta: LanguageModelV4StreamPart = { type: "response-metadata", id: "resp", modelId: "v2" };
    expect(mapAll(cfg(), [meta, meta])).toEqual([{ type: "start", responseId: "resp", modelVersion: "v2" }]);
    expect(mapAll(cfg(), [{ type: "response-metadata" }])).toEqual([{ type: "start" }]);
  });

  it("structural and unhandled parts produce nothing", () => {
    const parts: LanguageModelV4StreamPart[] = [
      { type: "stream-start", warnings: [] }, { type: "text-start", id: "1" }, { type: "text-end", id: "1" },
      { type: "reasoning-start", id: "r" }, { type: "reasoning-end", id: "r" },
      { type: "tool-input-start", id: "t", toolName: "Out" }, { type: "tool-input-end", id: "t" },
      { type: "tool-approval-request", approvalId: "a", toolCallId: "t" },
      { type: "tool-result", toolCallId: "t", toolName: "Out", result: {} },
      { type: "source", sourceType: "url", id: "s", url: "http://x" },
      { type: "raw", rawValue: 1 },
    ];
    expect(mapAll(cfg({ jsonSource: "tool" }), parts)).toEqual([]);
  });

  it("error part -> classified error event", () => {
    const out = mapAll(cfg(), [{ type: "error", error: new Error("rate limit reached") }]);
    expect(out).toMatchObject([{ type: "error", error: { kind: "rate_limit", retryable: true } }]);
  });

  it("error part under an aborted signal -> aborted", () => {
    const c = new AbortController();
    c.abort();
    const m = createStreamMapper(cfg(), c.signal);
    expect(m.map({ type: "error", error: new Error("x") })).toMatchObject([{ error: { kind: "aborted" } }]);
  });
});

describe("tool JSON", () => {
  const cfgTool = cfg({ jsonSource: "tool", toolName: "Out" });

  it("streams tool-input-delta as json-delta and ignores the final tool-call duplicate", () => {
    const out = mapAll(cfgTool, [
      { type: "tool-input-delta", id: "t1", delta: '{"a":' }, { type: "tool-input-delta", id: "t1", delta: '1}' },
      { type: "tool-call", toolCallId: "t1", toolName: "Out", input: '{"a":1}' },
    ]);
    expect(out).toEqual([{ type: "json-delta", text: '{"a":' }, { type: "json-delta", text: "1}" }]);
  });

  it("falls back to the tool-call input when no deltas streamed", () => {
    const out = mapAll(cfgTool, [{ type: "tool-call", toolCallId: "t1", toolName: "Out", input: '{"a":1}' }]);
    expect(out).toEqual([{ type: "json-delta", text: '{"a":1}' }]);
  });

  it("ignores tool calls for other tools but accepts any when toolName is unset", () => {
    const call: LanguageModelV4StreamPart = { type: "tool-call", toolCallId: "t1", toolName: "Other", input: "{}" };
    expect(mapAll(cfgTool, [call])).toEqual([]);
    expect(mapAll(cfg({ jsonSource: "tool" }), [call])).toEqual([{ type: "json-delta", text: "{}" }]);
  });

  it("tool parts are ignored when the JSON source is not a tool", () => {
    expect(mapAll(cfg({ jsonSource: "text" }), [{ type: "tool-input-delta", id: "t", delta: "x" }])).toEqual([]);
  });
});

describe("inline think tags", () => {
  it("splits reasoning chars from visible text and flushes at end", () => {
    const out = mapAll(cfg({ inlineThinkTags: true }), [
      { type: "text-delta", id: "1", delta: "<think>abc</think>he" },
      { type: "text-delta", id: "1", delta: "llo<thi" },
    ]);
    expect(out).toEqual([
      { type: "reasoning-delta", chars: 3 }, { type: "text-delta", text: "he" }, { type: "text-delta", text: "llo" }, { type: "text-delta", text: "<thi" },
    ]);
  });

  it("reports unterminated think text as reasoning at end", () => {
    const out = mapAll(cfg({ inlineThinkTags: true, jsonSource: "text" }), [{ type: "text-delta", id: "1", delta: "<think>abc" }]);
    expect(out).toEqual([{ type: "reasoning-delta", chars: 3 }]);
  });
});

describe("finish and usage", () => {
  const REASONS = [["stop", "stop"], ["length", "length"], ["content-filter", "content-filter"], ["tool-calls", "stop"], ["other", "stop"]] as const;

  it.each(REASONS)("finish %s -> usage then finish %s", (unified, reason) => {
    const out = mapAll(cfg(), [finishPart(unified)]);
    expect(out.map((e) => e.type)).toEqual(["usage", "finish"]);
    expect(out[1]).toEqual({ type: "finish", reason });
  });

  it("finish with unified error -> usage then server error", () => {
    const out = mapAll(cfg(), [{ type: "finish", usage: usageOf(), finishReason: { unified: "error", raw: "boom" } }]);
    expect(out[1]).toMatchObject({ type: "error", error: { kind: "server", message: "provider finished with error: boom" } });
    const unknown = mapAll(cfg(), [{ type: "finish", usage: usageOf(), finishReason: { unified: "error", raw: undefined } }]);
    expect(unknown[1]).toMatchObject({ error: { message: "provider finished with error: unknown" } });
  });

  it("mapUsage keeps explicit fields", () => {
    const u = mapUsage({
      inputTokens: { total: 100, noCache: 60, cacheRead: 30, cacheWrite: 10 },
      outputTokens: { total: 50, text: 20, reasoning: 30 },
    });
    expect(u).toEqual({ input: { noCache: 60, cacheRead: 30, cacheWrite: 10 }, output: { visible: 20, reasoning: 30 } });
  });

  it("mapUsage derives noCache and visible from totals and clamps negatives/undefined", () => {
    const derived = mapUsage({
      inputTokens: { total: 100, noCache: undefined, cacheRead: 30, cacheWrite: 10 },
      outputTokens: { total: 50, text: undefined, reasoning: 30 },
    });
    expect(derived).toEqual({ input: { noCache: 60, cacheRead: 30, cacheWrite: 10 }, output: { visible: 20, reasoning: 30 } });
    const empty = mapUsage({
      inputTokens: { total: undefined, noCache: undefined, cacheRead: -5, cacheWrite: undefined },
      outputTokens: { total: undefined, text: undefined, reasoning: undefined },
    });
    expect(empty).toEqual({ input: { noCache: 0, cacheRead: 0, cacheWrite: 0 }, output: { visible: 0, reasoning: 0 } });
  });
});
