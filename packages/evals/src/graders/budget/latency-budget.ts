import type { GradeContext, GradeResult } from "../types";
import { gradeBudget, LATENCY_BUDGET } from "./budgets";

/** Latency of the execution against `budgets.turnDeadlineMs` (override: `oracle.maxLatencyMs`). */
export function gradeLatencyBudget(_expected: unknown, _actual: unknown, context?: GradeContext): GradeResult {
  return gradeBudget(LATENCY_BUDGET, context);
}
