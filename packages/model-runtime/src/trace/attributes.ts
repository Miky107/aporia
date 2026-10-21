import type { InvocationRecord } from "../domain/result.js";
import type { Attributes } from "../ports/tracer.js";

export interface AttemptSpanInput {
  readonly provider: string;
  readonly requestModel: string;
  readonly responseModel?: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly finish: string;
  readonly strategy: string;
  readonly costMicroUsd: number;
  readonly committed: boolean;
  readonly errorKind?: string;
}

/** OTel GenAI + `aporia.*` attributes. Never includes prompt or output content (ADR-027 §2). */
export function attemptAttributes(a: AttemptSpanInput): Attributes {
  return {
    "gen_ai.operation.name": "chat",
    "gen_ai.provider.name": a.provider,
    "gen_ai.request.model": a.requestModel,
    ...(a.responseModel === undefined ? {} : { "gen_ai.response.model": a.responseModel }),
    "gen_ai.usage.input_tokens": a.inputTokens,
    "gen_ai.usage.output_tokens": a.outputTokens,
    "gen_ai.response.finish_reasons": a.finish,
    "aporia.strategy": a.strategy,
    "aporia.cost_micro_usd": a.costMicroUsd,
    "aporia.cache_read_tokens": a.cacheReadTokens,
    "aporia.cache_write_tokens": a.cacheWriteTokens,
    "aporia.committed": a.committed,
    ...(a.errorKind === undefined ? {} : { "aporia.error_kind": a.errorKind }),
  };
}

export function taskAttributes(r: InvocationRecord): Attributes {
  return {
    "aporia.prompt_version": r.promptVersion,
    "aporia.template_hash": r.templateHash,
    "aporia.input_hash": r.inputHash,
    "aporia.request_hash": r.requestHash,
    "aporia.strategy": r.strategy,
    "aporia.cost_micro_usd": r.costMicroUsd,
    "aporia.degraded": r.degraded,
    "gen_ai.response.model": r.modelId,
  };
}
