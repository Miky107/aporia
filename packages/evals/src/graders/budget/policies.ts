import { GUARDRAILS } from "@aporia/core/generated";

export interface BudgetPolicy {
  readonly maxLatencyMs: number;
  readonly maxCostMicroUsd: number;
}

const MICRO_USD_PER_USD = 1_000_000;

/** Per-turn budgets of contracts/policies.yaml (`guardrails.budgets`), from the generated contracts. */
export const TURN_BUDGET: BudgetPolicy = {
  maxLatencyMs: GUARDRAILS.budgets.turnDeadlineMs,
  maxCostMicroUsd: Math.round(GUARDRAILS.budgets.turnUsd * MICRO_USD_PER_USD),
};
