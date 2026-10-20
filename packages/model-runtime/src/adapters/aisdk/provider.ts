import type { LanguageModelV4, LanguageModelV4StreamPart } from "@ai-sdk/provider";
import { runtimeError } from "../../domain/errors.js";
import type { ProviderEvent } from "../../domain/events.js";
import type { ProviderId } from "../../domain/ids.js";
import type { ModelRequest } from "../../domain/request.js";
import type { ModelProvider } from "../../ports/model-provider.js";
import { classifyError } from "./errors-map.js";
import type { Family } from "./families.js";
import { jsonSourceOf, toCallOptions } from "./request-map.js";
import { createStreamMapper } from "./stream-map.js";
import { ADAPTER_VERSION } from "./versions.js";

export interface AiSdkProviderOptions {
  readonly id: ProviderId;
  readonly family: Family;
  /** Resolves the SDK model lazily (API keys come from the async `SecretStore`). */
  readonly languageModel: (providerModelId: string) => Promise<LanguageModelV4>;
  /** `providerModelId`s whose reasoning arrives as inline `<think>` text. */
  readonly inlineThinkTagModels?: ReadonlySet<string>;
}

async function* readParts(stream: ReadableStream<LanguageModelV4StreamPart>): AsyncGenerator<LanguageModelV4StreamPart> {
  const reader = stream.getReader();
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) yield r.value;
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

const terminal = (ev: ProviderEvent): boolean => ev.type === "finish" || ev.type === "error";

async function* run(o: AiSdkProviderOptions, req: ModelRequest, signal: AbortSignal): AsyncGenerator<ProviderEvent> {
  const model = await o.languageModel(req.model.providerModelId);
  const { stream } = await model.doStream(toCallOptions(req, o.family, o.id, signal));
  const mapper = createStreamMapper(
    {
      jsonSource: jsonSourceOf(req.output),
      toolName: req.output.kind === "json" ? req.output.name : undefined,
      inlineThinkTags: o.inlineThinkTagModels?.has(req.model.providerModelId) ?? false,
    },
    signal,
  );
  for await (const part of readParts(stream)) {
    const events = part.type === "finish" ? [...mapper.end(), ...mapper.map(part)] : mapper.map(part);
    for (const ev of events) {
      yield ev;
      if (terminal(ev)) return;
    }
  }
  yield* mapper.end();
  yield { type: "error", error: runtimeError("network", "stream ended without a finish event") };
}

/** Wraps one `LanguageModelV4` factory. Calls ONLY `doStream`; never throws; the last event is `finish` or `error`. */
export function createAiSdkProvider(o: AiSdkProviderOptions): ModelProvider {
  return {
    id: o.id,
    adapter: { kind: "aisdk", version: ADAPTER_VERSION },
    stream: async function* (req, signal) {
      try {
        yield* run(o, req, signal);
      } catch (e) {
        const error = classifyError(e, signal);
        yield error.kind === "aborted" ? { type: "finish", reason: "aborted" } : { type: "error", error };
      }
    },
  };
}
