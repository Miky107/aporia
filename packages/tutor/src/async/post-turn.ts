import { CONTEXT_RULES } from "@aporia/core/generated";
import type { AssembledContext, RunContext } from "@aporia/model-runtime";
import type { Finish } from "../loop/finish.js";
import type { TurnRun } from "../loop/turn-run.js";
import type { ThreadState } from "../domain/types.js";
import { assessTask, summarizeTask } from "../tasks/registry.js";

const MAX_JUSTIFICATION = 1200;
const MAX_CLAIM = 400;

/** Job calls get their own run id and the scheduler's signal: they never share the turn's abort nor its budget. */
function detached(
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

function summaryTurns(
  run: TurnRun,
  state: ThreadState,
): { eventId: string; role: "learner" | "tutor"; text: string }[] {
  const ids = state.recentEventIds;
  return state.recent.map((line, i) => ({
    eventId: `${ids[Math.floor(i / 2)] ?? run.turnId}:${line.role}`,
    role: line.role,
    text: line.text.slice(0, 4000),
  }));
}

function summarizeJob(run: TurnRun, state: ThreadState): void {
  if (state.turnsSinceSummary < CONTEXT_RULES.summarizeEveryTurns) return;
  const { deps } = run;
  run.deps.scheduler.submit({
    name: `summarize:${run.turnId}`,
    run: async (signal) => {
      const assembled = deps.assembler.assemble("summarize.thread", { state });
      const input = {
        ...(state.summary ? { previous: state.summary } : {}),
        turns: summaryTurns(run, state),
        lang: state.lang,
      };
      const result = await deps.runtime.run(
        summarizeTask,
        input,
        detached(run, "summary", assembled, signal),
      );
      if (result.ok)
        await deps.context.record(run.input.threadId, { kind: "summary", summary: result.output });
    },
  });
}

function assessJob(run: TurnRun, state: ThreadState, finish: Finish): void {
  const { interpretation } = finish;
  const { deps } = run;
  const objective = state.objective?.trim();
  // The criteria are the thread objective and nothing else. Without one there is nothing to judge against: no job runs.
  if (!deps.assessments || !objective || interpretation?.intent !== "justification") return;
  const sink = deps.assessments;
  const justification = (run.input.utterance.text ?? "").slice(0, MAX_JUSTIFICATION);
  deps.scheduler.submit({
    name: `assess:${run.turnId}`,
    run: async (signal) => {
      const assembled = deps.assembler.assemble("assess.justification", { state });
      const claim = (interpretation.justification?.claims?.[0]?.text ?? justification).slice(
        0,
        MAX_CLAIM,
      );
      const input = {
        claim,
        justification,
        lang: state.lang,
        criteria: [{ id: "objective", description: objective.slice(0, 200) }],
      };
      const result = await deps.runtime.run(
        assessTask,
        input,
        detached(run, "assess", assembled, signal),
      );
      if (result.ok)
        await sink.record({
          threadId: run.input.threadId,
          turnId: run.turnId,
          assessment: result.output,
        });
    },
  });
}

/** summarize.thread and assess.justification run after the turn closed, bounded by the scheduler; failures never reach the learner. */
export function schedulePostTurn(run: TurnRun, state: ThreadState, finish: Finish): void {
  summarizeJob(run, state);
  assessJob(run, state, finish);
}
