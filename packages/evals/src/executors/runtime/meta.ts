import type { InvocationRecord, Usage } from "@aporia/model-runtime";
import { offlineMeta, type ExecMeta, type ExecUsage } from "../../domain/exec";

export function usageOf(usage: Usage): ExecUsage {
  return {
    inputTokens: usage.input.noCache + usage.input.cacheRead + usage.input.cacheWrite,
    outputTokens: usage.output.visible + usage.output.reasoning,
  };
}

/** A repair happened when an attempt produced invalid output and a later one is what the runtime returned. */
export const wasRepaired = (invocation: InvocationRecord): boolean => invocation.attempts.some((a) => a.outcome === "invalid_output") || invocation.degraded;

/** Measurements of one invocation, as the budget graders and the cassette need them. */
export function metaOf(invocation: InvocationRecord, profile: string): ExecMeta {
  return {
    providerProfile: profile,
    modelId: invocation.modelId,
    promptVersion: invocation.promptVersion,
    templateHash: invocation.templateHash,
    structuredTier: invocation.strategy,
    repaired: wasRepaired(invocation),
    usage: usageOf(invocation.usage),
    costMicroUsd: invocation.costMicroUsd,
    latencyMs: invocation.latencyMs,
    ttftMs: invocation.firstTokenMs ?? null,
    source: "runtime",
  };
}

/** Meta for executions that failed before reaching the runtime (unknown task, invalid input). */
export const failedMeta = (profile: string, latencyMs: number): ExecMeta => ({ ...offlineMeta("runtime", profile), latencyMs });
