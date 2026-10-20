import { z } from "zod";
import type { ExecMeta } from "../../domain/exec";
import type { GradeContext, GradeResult } from "../types";
import { TURN_BUDGET, type BudgetPolicy } from "./policies";

const OracleSchema = z.object({
  maxLatencyMs: z.number().min(0).optional(),
  maxCostMicroUsd: z.number().min(0).optional(),
});

interface Budget {
  readonly oracleKey: keyof z.infer<typeof OracleSchema>;
  readonly policyKey: keyof BudgetPolicy;
  readonly measure: (meta: ExecMeta) => number;
  readonly unit: string;
  readonly ruleId: string;
}

/** Pure in (oracle, meta, policy): fails when the measurement exceeds the oracle override or the policy budget. */
export function gradeBudget(budget: Budget, context: GradeContext | undefined, policy: BudgetPolicy = TURN_BUDGET): GradeResult {
  const oracle = OracleSchema.safeParse(context?.oracle ?? {});
  if (!oracle.success) return { pass: false, score: 0, details: `budget oracle expects ${budget.oracleKey} as a non-negative number` };
  if (context?.meta === undefined) return { pass: true, score: 1, details: "no execution meta" };
  const limit = oracle.data[budget.oracleKey] ?? policy[budget.policyKey];
  const used = budget.measure(context.meta);
  const summary = `${String(used)} ${budget.unit} of ${String(limit)}`;
  if (used <= limit) return { pass: true, score: 1, details: summary };
  return { pass: false, score: limit / used, details: `over budget: ${summary}`, ruleIds: [budget.ruleId] };
}

export const LATENCY_BUDGET: Budget = {
  oracleKey: "maxLatencyMs",
  policyKey: "maxLatencyMs",
  measure: (meta) => meta.latencyMs,
  unit: "ms",
  ruleId: "budget.latency",
};

export const COST_BUDGET: Budget = {
  oracleKey: "maxCostMicroUsd",
  policyKey: "maxCostMicroUsd",
  measure: (meta) => meta.costMicroUsd,
  unit: "micro-USD",
  ruleId: "budget.cost",
};
