import type { BudgetView } from "../domain/context.js";
import { TOKENS_PER_PRICE_UNIT } from "../cost/pricing.js";
import type { Pricing } from "../registry/catalog-schema.js";

/** Pessimistic reservation: whole estimated input at input price plus the full output cap at output price. */
export function estimateCostMicroUsd(pricing: Pricing, inputTokens: number, maxOutputTokens: number): number {
  return Math.ceil((inputTokens * (pricing.inputPerMTok ?? 0) + maxOutputTokens * (pricing.outputPerMTok ?? 0)) / TOKENS_PER_PRICE_UNIT);
}

export interface GuardInput {
  readonly view: BudgetView;
  readonly invocationSpentMicroUsd: number;
  readonly estimateMicroUsd: number;
  readonly hardStopAt: number;
  /** BYOK is accounted, never charged. */
  readonly enforce: boolean;
}

export function withinBudget(g: GuardInput): boolean {
  if (!g.enforce || g.view.limitMicroUsd === null) return true;
  const committed = g.view.spentMicroUsd + g.view.reservedMicroUsd + g.invocationSpentMicroUsd + g.estimateMicroUsd;
  return committed <= g.view.limitMicroUsd * g.hardStopAt;
}
