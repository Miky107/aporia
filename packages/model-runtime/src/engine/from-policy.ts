import type { RuntimePolicy } from "./types.js";
import type { FallbackLadder } from "../routing/ladder.js";

/** Structural slice of the generated `RUNTIME_POLICY` (policies.yaml `runtime` block). */
export interface GeneratedRuntimePolicy {
  readonly budget: { readonly charsPerToken: number; readonly hardStopAt: number };
  readonly fallback: { readonly ladder: readonly unknown[] };
  readonly repair: { readonly maxAttempts: number; readonly maxIssues: number };
  readonly retry: { readonly backoffMs: { readonly base: number } };
  readonly stall: { readonly failoverMs: number };
  readonly structured: { readonly allowPrompted: boolean; readonly strategyOrder: readonly string[] };
}

/** Pure mapper from `RUNTIME_POLICY` to the engine's `RuntimePolicy`; the ladder is data and passes through. */
export function policyFromGenerated(p: GeneratedRuntimePolicy): RuntimePolicy {
  return {
    strategyOrder: p.structured.strategyOrder as RuntimePolicy["strategyOrder"],
    allowPrompted: p.structured.allowPrompted,
    repairMaxAttempts: p.repair.maxAttempts,
    maxRepairIssues: p.repair.maxIssues,
    stallFailoverMs: p.stall.failoverMs,
    retryBackoffMs: p.retry.backoffMs.base,
    hardStopAt: p.budget.hardStopAt,
    charsPerToken: p.budget.charsPerToken,
    ladder: p.fallback.ladder as FallbackLadder,
  };
}
