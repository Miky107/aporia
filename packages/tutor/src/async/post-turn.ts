import { CONTEXT_RULES } from "@aporia/core/generated";
import type { Finish } from "../loop/finish.js";
import type { TurnRun } from "../loop/turn-run.js";
import type { ThreadState } from "../domain/types.js";
import { assessTask, summarizeTask } from "../tasks/registry.js";
import { detached } from "./detached.js";
import { slowLayerJob } from "./slow-layer.js";

const MAX_JUSTIFICATION = 1200;
const MAX_CLAIM = 400;
const SUMMARY_LINE_MAX = 1200;
const SUMMARY_TOTAL_MAX = 6000;

type SummaryTurn = { eventId: string; role: "learner" | "tutor"; text: string };

/**
 * Every line since the last summary (not just `recent`, which keeps two turns). Each line is cut, and when the total
 * is over budget the oldest go first, so the summary input stays bounded however long the run was deferred.
 */
function summaryTurns(state: ThreadState): SummaryTurn[] {
  const lines = (state.unsummarized ?? []).map((l) => ({
    eventId: `${l.turnId}:${l.role}`,
    role: l.role,
    text: l.text.slice(0, SUMMARY_LINE_MAX),
  }));
  const kept: SummaryTurn[] = [];
  let total = 0;
  for (const line of [...lines].reverse()) {
    total += line.text.length;
    if (total > SUMMARY_TOTAL_MAX) break;
    kept.unshift(line);
  }
  return kept;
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
        turns: summaryTurns(state),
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

/** summarize.thread, assess.justification and slow.generate_code run after the turn closed, bounded by the scheduler; failures never reach the learner. */
export function schedulePostTurn(run: TurnRun, state: ThreadState, finish: Finish): void {
  summarizeJob(run, state);
  assessJob(run, state, finish);
  slowLayerJob(run, state, finish);
}
