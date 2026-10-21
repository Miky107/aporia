import type { AssembledContext, RunContext } from "@aporia/model-runtime";
import type { TurnRun } from "../loop/turn-run.js";

/** Job calls get their own run id and the scheduler's signal: they never share the turn's abort nor its budget. */
export function detached(
  run: TurnRun,
  suffix: string,
  assembled: AssembledContext,
  signal: AbortSignal,
): RunContext {
  return {
    sessionId: run.input.sessionId,
    turnId: `${run.turnId}:${suffix}`,
    assembled,
    signal,
    tenancy: run.deps.tenancy,
    aiMode: run.deps.aiMode,
  };
}
