import type { LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { describe, expect, it } from "vitest";
import type { ProviderEvent } from "../../domain/events.js";
import { FAMILIES } from "./families.js";
import { createAiSdkProvider } from "./provider.js";
import { SCHEMA, collect, fakeModel, finishPart, makeRequest, streamOf, type FakeModel } from "./test-fixtures.js";

const found = FAMILIES["openai-compatible"];
if (!found) throw new Error("family missing");
const family = found;

function providerFor(model: FakeModel, inline?: ReadonlySet<string>): ReturnType<typeof createAiSdkProvider> {
  return createAiSdkProvider({ id: "ollama", family, languageModel: () => Promise.resolve(model), ...(inline ? { inlineThinkTagModels: inline } : {}) });
}

const okModel = (parts: readonly LanguageModelV4StreamPart[]): FakeModel => fakeModel(() => Promise.resolve({ stream: streamOf(parts) }));
const types = (events: readonly ProviderEvent[]): string[] => events.map((e) => e.type);
const terminals = (events: readonly ProviderEvent[]): number => events.filter((e) => e.type === "finish" || e.type === "error").length;

describe("createAiSdkProvider", () => {
  it("describes itself as an aisdk adapter", () => {
    const p = providerFor(okModel([]));
    expect(p.id).toBe("ollama");
    expect(p.adapter.kind).toBe("aisdk");
  });

  it("streams text then usage and exactly one finish, last", async () => {
    const model = okModel([
      { type: "response-metadata", id: "r1", modelId: "v" },
      { type: "text-delta", id: "1", delta: "he" },
      { type: "text-delta", id: "1", delta: "llo" },
      finishPart("stop"),
    ]);
    const events = await collect(providerFor(model).stream(makeRequest(), new AbortController().signal));
    expect(types(events)).toEqual(["start", "text-delta", "text-delta", "usage", "finish"]);
    expect(terminals(events)).toBe(1);
  });

  it("only calls doStream (doGenerate throws) and passes mapped call options", async () => {
    const model = okModel([finishPart()]);
    const signal = new AbortController().signal;
    await collect(providerFor(model).stream(makeRequest({ reasoning: "off", output: { kind: "json", strategy: "forced-tool", name: "Out", schema: SCHEMA } }), signal));
    expect(model.calls).toHaveLength(1);
    expect(model.calls[0]?.abortSignal).toBe(signal);
    expect(model.calls[0]?.reasoning).toBe("none");
    expect(model.calls[0]?.providerOptions).toBeUndefined();
    expect(model.calls[0]?.toolChoice).toEqual({ type: "tool", toolName: "Out" });
  });

  it("forced-tool JSON arrives as json-delta", async () => {
    const model = okModel([
      { type: "tool-input-delta", id: "t", delta: '{"a":' }, { type: "tool-input-delta", id: "t", delta: '"x"}' },
      { type: "tool-call", toolCallId: "t", toolName: "Out", input: '{"a":"x"}' },
      finishPart("tool-calls"),
    ]);
    const req = makeRequest({ output: { kind: "json", strategy: "forced-tool", name: "Out", schema: SCHEMA } });
    const events = await collect(providerFor(model).stream(req, new AbortController().signal));
    expect(events.filter((e) => e.type === "json-delta")).toHaveLength(2);
    expect(events.at(-1)).toEqual({ type: "finish", reason: "stop" });
  });

  it("flushes held think-tag text before the finish", async () => {
    const model = okModel([{ type: "text-delta", id: "1", delta: "ok<thi" }, finishPart()]);
    const events = await collect(providerFor(model, new Set(["prov-model"])).stream(makeRequest(), new AbortController().signal));
    expect(events).toEqual([
      { type: "text-delta", text: "ok" }, { type: "text-delta", text: "<thi" },
      expect.objectContaining({ type: "usage" }), { type: "finish", reason: "stop" },
    ]);
  });

});

describe("createAiSdkProvider failures", () => {
  it("stops at an error part: exactly one terminal, nothing after", async () => {
    const model = okModel([{ type: "error", error: new Error("rate limit") }, { type: "text-delta", id: "1", delta: "late" }, finishPart()]);
    const events = await collect(providerFor(model).stream(makeRequest(), new AbortController().signal));
    expect(types(events)).toEqual(["error"]);
  });

  it("a doStream rejection becomes a classified error event, never a throw", async () => {
    const model = fakeModel(() => Promise.reject(new Error("fetch failed")));
    const events = await collect(providerFor(model).stream(makeRequest(), new AbortController().signal));
    expect(events).toMatchObject([{ type: "error", error: { kind: "network", retryable: true } }]);
  });

  it("a languageModel (secret resolution) rejection becomes an error event", async () => {
    const p = createAiSdkProvider({ id: "x", family, languageModel: () => Promise.reject(new Error("no key")) });
    const events = await collect(p.stream(makeRequest(), new AbortController().signal));
    expect(events).toMatchObject([{ type: "error", error: { kind: "server", message: "no key" } }]);
  });

  it("abort -> finish aborted", async () => {
    const controller = new AbortController();
    const model = fakeModel(() => {
      controller.abort();
      return Promise.reject(new Error("The operation was aborted"));
    });
    const events = await collect(providerFor(model).stream(makeRequest(), controller.signal));
    expect(events).toEqual([{ type: "finish", reason: "aborted" }]);
  });

  it("a stream that ends without finish -> network error after flushing", async () => {
    const model = okModel([{ type: "text-delta", id: "1", delta: "partial" }]);
    const events = await collect(providerFor(model).stream(makeRequest(), new AbortController().signal));
    expect(types(events)).toEqual(["text-delta", "error"]);
    expect(events.at(-1)).toMatchObject({ error: { kind: "network", message: "stream ended without a finish event" } });
  });

});

describe("createAiSdkProvider stream lifecycle", () => {
  it("a stream that errors mid-read becomes an error event", async () => {
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
      pull(controller) {
        controller.error(new Error("ECONNRESET"));
      },
    });
    const events = await collect(providerFor(fakeModel(() => Promise.resolve({ stream }))).stream(makeRequest(), new AbortController().signal));
    expect(events).toMatchObject([{ type: "error", error: { kind: "network" } }]);
  });

  it("cancels the underlying stream when the consumer stops early", async () => {
    let cancelled = false;
    const stream = new ReadableStream<LanguageModelV4StreamPart>({
      pull(controller) {
        controller.enqueue({ type: "text-delta", id: "1", delta: "x" });
      },
      cancel() {
        cancelled = true;
      },
    });
    const it = providerFor(fakeModel(() => Promise.resolve({ stream }))).stream(makeRequest(), new AbortController().signal)[Symbol.asyncIterator]();
    await it.next();
    await it.return?.();
    expect(cancelled).toBe(true);
  });
});
