import type { LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4StreamPart, LanguageModelV4Usage } from "@ai-sdk/provider";
import type { ProviderEvent } from "../../domain/events.js";
import type { ModelRequest } from "../../domain/request.js";

export const SCHEMA = { type: "object", properties: { a: { type: "string" } } } as const;

export function makeRequest(over: Partial<ModelRequest> = {}): ModelRequest {
  return {
    model: { modelId: "m.one", providerModelId: "prov-model" },
    system: [{ text: "sys", cache: false }],
    messages: [{ role: "user", text: "hi" }],
    output: { kind: "text" },
    maxOutputTokens: 100,
    reasoning: "default",
    ...over,
  };
}

export const usageOf = (over: Partial<{ in: number; out: number; reasoning: number }> = {}): LanguageModelV4Usage => ({
  inputTokens: { total: over.in ?? 10, noCache: over.in ?? 10, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: (over.out ?? 5) + (over.reasoning ?? 0), text: over.out ?? 5, reasoning: over.reasoning ?? 0 },
});

export const finishPart = (unified: "stop" | "length" | "content-filter" | "tool-calls" | "error" | "other" = "stop"): LanguageModelV4StreamPart => ({
  type: "finish",
  usage: usageOf(),
  finishReason: { unified, raw: unified },
});

export const streamOf = (parts: readonly LanguageModelV4StreamPart[]): ReadableStream<LanguageModelV4StreamPart> =>
  new ReadableStream({
    start(controller) {
      for (const p of parts) controller.enqueue(p);
      controller.close();
    },
  });

export interface FakeModel extends LanguageModelV4 {
  readonly calls: LanguageModelV4CallOptions[];
}

/** Fake V4 model: `doGenerate` always throws, so any use of it fails the test. */
export function fakeModel(doStream: (o: LanguageModelV4CallOptions) => Promise<{ stream: ReadableStream<LanguageModelV4StreamPart> }>): FakeModel {
  const calls: LanguageModelV4CallOptions[] = [];
  return {
    specificationVersion: "v4",
    provider: "fake",
    modelId: "fake-model",
    supportedUrls: {},
    calls,
    doGenerate: () => {
      throw new Error("doGenerate must never be called");
    },
    doStream: async (o) => {
      calls.push(o);
      return doStream(o);
    },
  };
}

export async function collect(events: AsyncIterable<ProviderEvent>): Promise<ProviderEvent[]> {
  const out: ProviderEvent[] = [];
  for await (const e of events) out.push(e);
  return out;
}
