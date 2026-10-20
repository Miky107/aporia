// Composition root: builds every pipeline from one validated config. Adapters and schemas are injected.
import type { ZodType } from "zod";
import { GUARD_CATALOG, type CatalogEntry } from "./catalog.js";
import { resolvePolicy } from "./config/policy.js";
import { parseGuardrailsConfig, type GuardrailsConfig, type GuardrailsConfigInput, type Mode } from "./config/schema.js";
import { chunkScanGuard, createNonce, envelopeGuard, resultTruncateGuard, type UntrustedChunk } from "./context/untrusted.js";
import { createScanner } from "./lexicons/scanner.js";
import { bodyLimitGuard, truncateGuard } from "./input/limits.js";
import { harmfulGuard, injectionGuard, jailbreakGuard, selfHarmGuard } from "./input/lexical.js";
import { languageGuard, offTopicGuard, sttConfidenceGuard } from "./input/context-signals.js";
import { hedgeCapGuard, spanGuard, type InterpretationInput } from "./input/interpretation.js";
import { createTurnInput, type TurnFields, type TurnInput } from "./input/turn-input.js";
import { noopMetrics, type MetricsSink } from "./metrics.js";
import { callLimitGuard, concurrencyGuard, rateLimitGuard, type Concurrency, type RateRequest, type TurnCalls } from "./ops/limits.js";
import { periodBudgetGuard, turnBudgetGuard, type SpendRequest } from "./ops/budget.js";
import { structuredOutputGuard, type RawOutput } from "./output/structured.js";
import { answerLeakGuard, danglingRefsGuard, outputLanguageGuard } from "./output/text.js";
import { sceneLeakGuard, sceneRefsGuard, sceneTextBoundsGuard, sceneValidityGuard, type SceneAdapter } from "./output/scene.js";
import { thinkStripGuard } from "./output/think.js";
import { lengthGuard, questionsGuard, verdictGuard } from "./output/tone.js";
import { observed, pipeline } from "./pipeline.js";
import { fallbackPrivacyGuard, routeFilterGuard, type FallbackHop, type RouteCandidate } from "./privacy/route.js";
import { traceRedactGuard, turnRedactGuard } from "./privacy/redact.js";
import { streamPipeline } from "./stream-pipeline.js";
import { answerLeakStreamGuard } from "./stream/answer-leak.js";
import { outputCapStreamGuard } from "./stream/length.js";
import { thinkStreamGuard } from "./stream/think.js";
import { verdictStreamGuard } from "./stream/tone.js";
import { baseUrlGuard, type BaseUrlCheck } from "./tool/base-url.js";
import { mcpGuard, toolAllowGuard, toolArgsGuard, type McpCall, type ToolCall } from "./tool/calls.js";
import type { Guard, GuardrailsPolicy, StreamGuard } from "./types.js";

export interface KitDeps {
  readonly sink?: MetricsSink;
  /** Per-tool argument schemas (TL-02); tools without a schema are rejected there. */
  readonly toolSchemas?: Readonly<Record<string, ZodType>>;
  readonly nonce?: () => string;
}

export interface InventoryEntry extends CatalogEntry {
  readonly mode: Mode;
  readonly pinned: boolean;
}

export interface GuardrailsKit {
  readonly config: GuardrailsConfig;
  readonly policy: GuardrailsPolicy;
  turn(fields: TurnFields): TurnInput;
  readonly input: Guard<TurnInput>;
  readonly interpretation: Guard<InterpretationInput>;
  readonly material: Guard<UntrustedChunk>;
  readonly toolResult: Guard<UntrustedChunk>;
  readonly text: Guard<string>;
  scene<S>(adapter: SceneAdapter<S>): Guard<S>;
  structured<T>(schema: ZodType<T>): Guard<RawOutput, T | undefined>;
  readonly stream: StreamGuard;
  readonly toolCall: Guard<ToolCall>;
  readonly mcp: Guard<McpCall>;
  readonly baseUrl: Guard<BaseUrlCheck>;
  readonly tracePii: Guard<string>;
  readonly ops: {
    readonly turnBudget: Guard<SpendRequest>;
    readonly periodBudget: Guard<SpendRequest>;
    readonly callLimit: Guard<TurnCalls>;
    readonly concurrency: Guard<Concurrency>;
    readonly rateLimit: Guard<RateRequest>;
  };
  readonly privacy: {
    readonly routeFilter: Guard<RouteCandidate>;
    readonly fallback: Guard<FallbackHop>;
  };
  inventory(): readonly InventoryEntry[];
}

export function fromPolicy(raw: GuardrailsConfigInput | GuardrailsConfig = {}, deps: KitDeps = {}): GuardrailsKit {
  const config = parseGuardrailsConfig(raw);
  const policy = resolvePolicy(config);
  const sink = deps.sink ?? noopMetrics;
  const scanner = createScanner();
  const nonce = deps.nonce ?? createNonce;
  const chain = <T>(id: string, guards: readonly Guard<T, T>[]) => pipeline(guards, { id, sink });
  return {
    config,
    policy,
    turn: (fields) => createTurnInput(fields, scanner),
    input: chain("input", [
      bodyLimitGuard(config), selfHarmGuard(), harmfulGuard(), truncateGuard(config), turnRedactGuard(config),
      injectionGuard(config), jailbreakGuard(config), offTopicGuard(config), languageGuard(config), sttConfidenceGuard(config),
    ]),
    interpretation: chain("interpretation", [hedgeCapGuard(config), spanGuard()]),
    material: chain("material", [chunkScanGuard("IN-05", config, scanner), envelopeGuard(nonce)]),
    toolResult: chain("tool-result", [resultTruncateGuard(config), chunkScanGuard("TL-05", config, scanner), envelopeGuard(nonce)]),
    text: chain("text", [
      thinkStripGuard(), answerLeakGuard(config), danglingRefsGuard(), verdictGuard(),
      lengthGuard(config), questionsGuard(config), outputLanguageGuard(config),
    ]),
    scene: <S>(adapter: SceneAdapter<S>) =>
      chain<S>("scene", [sceneValidityGuard(adapter), sceneTextBoundsGuard(config, adapter), sceneRefsGuard(adapter), sceneLeakGuard(config, adapter)]),
    structured: (schema) => observed(structuredOutputGuard(config, schema), sink),
    stream: streamPipeline([thinkStreamGuard(), answerLeakStreamGuard(config), verdictStreamGuard(), outputCapStreamGuard(config)], sink),
    toolCall: chain("tool-call", [toolAllowGuard(config), toolArgsGuard(config, deps.toolSchemas ?? {})]),
    mcp: observed(mcpGuard(config), sink),
    baseUrl: observed(baseUrlGuard(), sink),
    tracePii: observed(traceRedactGuard(config), sink),
    ops: {
      turnBudget: observed(turnBudgetGuard(config), sink),
      periodBudget: observed(periodBudgetGuard(config), sink),
      callLimit: observed(callLimitGuard(config), sink),
      concurrency: observed(concurrencyGuard(config), sink),
      rateLimit: observed(rateLimitGuard(config), sink),
    },
    privacy: { routeFilter: observed(routeFilterGuard(config), sink), fallback: observed(fallbackPrivacyGuard(config), sink) },
    inventory: () => GUARD_CATALOG.map((e) => ({ ...e, mode: policy.modeOf(e.id), pinned: policy.isPinned(e.id) })),
  };
}
