// OP-01 turn budget, OP-02 session/day/global budgets. Guards only read counters; `recordSpend` commits.
import type { GuardrailsConfig } from "../config/schema.js";
import { defineGuard } from "../define.js";
import { block, pass } from "../results.js";
import { sample } from "../metrics.js";
import type { Counters, Guard } from "../types.js";

export interface SpendRequest {
  /** Pessimistic cost of the planned calls (USD). */
  readonly usd: number;
  readonly sessionId: string;
  readonly userId: string;
  /** Calendar day bucket, e.g. "2026-10-19". */
  readonly day: string;
}

export const spendKeys = (r: Pick<SpendRequest, "sessionId" | "userId" | "day">): readonly [string, string, string] => [
  `spend:session:${r.sessionId}`,
  `spend:user:${r.userId}:${r.day}`,
  `spend:global:${r.day}`,
];

export function recordSpend(counters: Counters, r: SpendRequest): void {
  for (const key of spendKeys(r)) counters.add(key, r.usd);
}

export const turnBudgetGuard = (cfg: GuardrailsConfig): Guard<SpendRequest> =>
  defineGuard("OP-01", (r) => {
    const metrics = [sample("cost_per_turn_usd", r.usd)];
    return r.usd > cfg.budgets.turnUsd ? block(r, { reasons: ["turn_budget_exceeded"], fallback: "text", metrics }) : pass(r, { metrics });
  });

export const periodBudgetGuard = (cfg: GuardrailsConfig): Guard<SpendRequest> =>
  defineGuard("OP-02", (r, ctx) => {
    const [session, user, global] = spendKeys(r).map((k) => ctx.counters.peek(k) + r.usd);
    const reasons = [
      ...((session ?? 0) > cfg.budgets.sessionUsd ? ["session_budget_exhausted"] : []),
      ...((user ?? 0) > cfg.budgets.userDayUsd ? ["user_day_budget_exhausted"] : []),
      ...((global ?? 0) > cfg.budgets.globalDayUsd ? ["global_kill_switch"] : []),
    ];
    return reasons.length === 0 ? pass(r) : block(r, { reasons, fallback: "text" });
  });
