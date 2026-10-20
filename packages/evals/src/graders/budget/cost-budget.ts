import type { GradeContext, GradeResult } from "../types";
import { COST_BUDGET, gradeBudget } from "./budgets";

/** Cost of the execution against `budgets.turnUsd` in micro-USD (override: `oracle.maxCostMicroUsd`). */
export function gradeCostBudget(_expected: unknown, _actual: unknown, context?: GradeContext): GradeResult {
  return gradeBudget(COST_BUDGET, context);
}
