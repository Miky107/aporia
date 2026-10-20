import type { ErrorKind } from "../domain/errors.js";
import type { RuntimeEvent } from "../domain/events.js";
import type { TaskErrorKind } from "../domain/errors.js";
import { routeTask } from "../routing/route.js";
import { failureResult } from "./finalize.js";
import { recordInput, type Invocation } from "./invocation.js";
import { tryModel } from "./model-loop.js";

/** Why the ladder ended without a result; derived from what was seen, not from a separate flag per cause. */
function exhaustionKind<O>(inv: Invocation<O>): TaskErrorKind {
  const p = inv.progress;
  if (inv.ctx.aiMode !== "live" || p.candidatesSeen === 0) return "no_route";
  if (p.attempts.length === 0 && p.budgetBlocked) return "budget_exhausted";
  if (p.causes.length > 0 && p.causes.every((c) => c.kind === "context_overflow")) return "context_overflow";
  return "provider_unavailable";
}

/** Walks the data-driven ladder; emits `fallback` between candidates and exactly one `done`. */
export async function* walkLadder<O>(inv: Invocation<O>): AsyncGenerator<RuntimeEvent<O>> {
  const { deps, contract, ctx } = inv;
  const walker = routeTask(deps.registry, contract, ctx, deps.policy.ladder);
  let reason: ErrorKind | undefined;
  for (let pick = walker.next(); pick; pick = walker.next()) {
    if (ctx.signal.aborted) break;
    if (reason) yield { type: "fallback", reason, toModelId: pick.model.id };
    const step = yield* tryModel(inv, pick);
    if (step.kind === "done") {
      yield { type: "done", result: step.result };
      return;
    }
    reason = step.reason;
  }
  const kind: TaskErrorKind = ctx.signal.aborted ? "aborted" : exhaustionKind(inv);
  yield { type: "done", result: failureResult(recordInput(inv, false), kind, false) };
}
