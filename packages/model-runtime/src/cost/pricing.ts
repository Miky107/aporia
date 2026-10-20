import type { Usage } from "../domain/usage.js";
import type { Pricing } from "../registry/catalog-schema.js";

export const TOKENS_PER_PRICE_UNIT = 1_000_000;

/**
 * Prices are integer micro-USD per 1M tokens (contract unit), so `tokens × price` is an exact integer sum
 * that is divided and rounded once: no floating-point drift across attempts.
 */
export function computeCostMicroUsd(pricing: Pricing, usage: Usage, reportedMicroUsd?: number): number {
  if (reportedMicroUsd !== undefined) return Math.round(reportedMicroUsd);
  const out = usage.output.visible + usage.output.reasoning;
  const total =
    usage.input.noCache * (pricing.inputPerMTok ?? 0) +
    usage.input.cacheRead * (pricing.cacheReadPerMTok ?? 0) +
    usage.input.cacheWrite * (pricing.cacheWritePerMTok ?? 0) +
    out * (pricing.outputPerMTok ?? 0);
  return Math.round(total / TOKENS_PER_PRICE_UNIT);
}
