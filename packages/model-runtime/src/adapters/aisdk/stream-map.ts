import type { LanguageModelV4FinishReason, LanguageModelV4StreamPart, LanguageModelV4Usage } from "@ai-sdk/provider";
import { runtimeError } from "../../domain/errors.js";
import type { ProviderEvent } from "../../domain/events.js";
import type { Usage } from "../../domain/usage.js";
import { classifyError } from "./errors-map.js";
import type { JsonSource } from "./request-map.js";
import { createThinkFilter, type ThinkFilter } from "./think-tags.js";

const nonNeg = (n: number | undefined): number => (n === undefined || n < 0 ? 0 : n);

export function mapUsage(u: LanguageModelV4Usage): Usage {
  const cacheRead = nonNeg(u.inputTokens.cacheRead);
  const cacheWrite = nonNeg(u.inputTokens.cacheWrite);
  const noCache = u.inputTokens.noCache ?? nonNeg((u.inputTokens.total ?? 0) - cacheRead - cacheWrite);
  const reasoning = nonNeg(u.outputTokens.reasoning);
  const visible = u.outputTokens.text ?? nonNeg((u.outputTokens.total ?? 0) - reasoning);
  return { input: { noCache: nonNeg(noCache), cacheRead, cacheWrite }, output: { visible: nonNeg(visible), reasoning } };
}

type Finish = Extract<ProviderEvent, { type: "finish" }>["reason"];
const FINISH: Readonly<Record<LanguageModelV4FinishReason["unified"], Finish | "error">> = {
  stop: "stop", length: "length", "content-filter": "content-filter", "tool-calls": "stop", other: "stop", error: "error",
};

export interface MapConfig {
  readonly jsonSource: JsonSource;
  readonly toolName: string | undefined;
  readonly inlineThinkTags: boolean;
}

/** Per-attempt mapper state; one instance per `doStream` call. */
export interface StreamMapper {
  map(part: LanguageModelV4StreamPart): readonly ProviderEvent[];
  /** Events for a stream that ended: held-back think-tag text. */
  end(): readonly ProviderEvent[];
}

const textEvent = (cfg: MapConfig, text: string): ProviderEvent =>
  cfg.jsonSource === "text" ? { type: "json-delta", text } : { type: "text-delta", text };

function splitEvents(cfg: MapConfig, filter: ThinkFilter | undefined, text: string): readonly ProviderEvent[] {
  if (!filter) return text === "" ? [] : [textEvent(cfg, text)];
  const { visible, reasoningChars } = filter.push(text);
  return [
    ...(reasoningChars > 0 ? [{ type: "reasoning-delta", chars: reasoningChars } as const] : []),
    ...(visible === "" ? [] : [textEvent(cfg, visible)]),
  ];
}

function finishEvents(part: Extract<LanguageModelV4StreamPart, { type: "finish" }>): readonly ProviderEvent[] {
  const reason = FINISH[part.finishReason.unified];
  const usage: ProviderEvent = { type: "usage", usage: mapUsage(part.usage) };
  if (reason === "error") return [usage, { type: "error", error: runtimeError("server", `provider finished with error: ${part.finishReason.raw ?? "unknown"}`) }];
  return [usage, { type: "finish", reason }];
}

export function createStreamMapper(cfg: MapConfig, signal: AbortSignal): StreamMapper {
  const filter = cfg.inlineThinkTags ? createThinkFilter() : undefined;
  const streamedTools = new Set<string>();
  let started = false;

  const tool = (part: LanguageModelV4StreamPart): readonly ProviderEvent[] => {
    if (cfg.jsonSource !== "tool") return [];
    if (part.type === "tool-input-delta") {
      streamedTools.add(part.id);
      return [{ type: "json-delta", text: part.delta }];
    }
    if (part.type === "tool-call" && !streamedTools.has(part.toolCallId) && (cfg.toolName === undefined || part.toolName === cfg.toolName)) {
      return [{ type: "json-delta", text: part.input }];
    }
    return [];
  };

  const meta = (part: Extract<LanguageModelV4StreamPart, { type: "response-metadata" }>): readonly ProviderEvent[] => {
    if (started) return [];
    started = true;
    return [{ type: "start", ...(part.id === undefined ? {} : { responseId: part.id }), ...(part.modelId === undefined ? {} : { modelVersion: part.modelId }) }];
  };

  return {
    map: (part) => {
      switch (part.type) {
        case "text-delta":
          return cfg.jsonSource === "tool" ? [] : splitEvents(cfg, filter, part.delta);
        case "reasoning-delta":
          return part.delta === "" ? [] : [{ type: "reasoning-delta", chars: part.delta.length }];
        case "tool-input-delta":
        case "tool-call":
          return tool(part);
        case "response-metadata":
          return meta(part);
        case "finish":
          return finishEvents(part);
        case "error":
          return [{ type: "error", error: classifyError(part.error, signal) }];
        default:
          return [];
      }
    },
    end: () => {
      const tail = filter?.flush();
      if (!tail) return [];
      return [
        ...(tail.reasoningChars > 0 ? [{ type: "reasoning-delta", chars: tail.reasoningChars } as const] : []),
        ...(tail.visible === "" ? [] : [textEvent(cfg, tail.visible)]),
      ];
    },
  };
}
