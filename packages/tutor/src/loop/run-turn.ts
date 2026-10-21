import { initialSnapshot } from "../discovery/snapshot.js";
import { decide } from "../engine/decide.js";
import type { TurnInput, TurnResult, TutorSink } from "../domain/types.js";
import type { ResolvedDeps } from "./deps.js";
import { engineStep } from "./discovery-step.js";
import { fallback, type Finish } from "./finish.js";
import { loadFrame, type Frame } from "./frame.js";
import { interpret } from "./interpret.js";
import { clarify, explain, plan } from "./respond.js";
import { screenSafety } from "./safety.js";
import { settle } from "./settle.js";
import { TurnRun } from "./turn-run.js";
import { watchTurn } from "./watchers.js";

/**
 * The declarative step graph of a turn (R-07 §3.2):
 *   interpret -> decide (pure code) -> clarify | explain | plan ∥ compose -> settle
 * Interpret and plan are the only serial model calls before the first `tutor.delta`.
 */
async function stages(run: TurnRun, frame: Frame): Promise<Finish> {
  const screened = screenSafety(run);
  if (screened) return screened;
  const read = await interpret(run, frame);
  if (!read.ok) return fallback(read.kind);
  const interpretation = read.output;
  const input = {
    interpretation,
    utterance: run.input.utterance,
    state: frame.state,
    anchorSpec: frame.anchor?.spec,
  };
  const step = engineStep(input, decide(input), frame.state.engine ?? initialSnapshot());
  run.engine = step.engine;
  const { decision } = step;
  switch (decision.kind) {
    case "clarify":
      return clarify(run, frame, interpretation, decision);
    case "explain":
      return frame.anchor
        ? explain(run, frame, interpretation, decision)
        : plan(run, frame, interpretation, decision);
    case "plan":
      return plan(run, frame, interpretation, decision);
  }
}

export async function runTurn(
  deps: ResolvedDeps,
  input: TurnInput,
  sink: TutorSink,
  signal: AbortSignal,
): Promise<TurnResult> {
  const run = new TurnRun(deps, input, sink);
  const stop = watchTurn(run, signal);
  let frame: Frame | undefined;
  try {
    frame = await loadFrame(run);
    const finish = await stages(run, frame);
    return await settle(run, frame, finish);
  } catch {
    return await settle(run, frame, fallback("provider_down"));
  } finally {
    stop();
  }
}
