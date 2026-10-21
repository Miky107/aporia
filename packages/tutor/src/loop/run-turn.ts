import type { Interpretation } from "@aporia/core/generated";
import { initialSnapshot } from "../discovery/snapshot.js";
import { decide } from "../engine/decide.js";
import {
  isThreadMode,
  nextStance,
  pendingStance,
  stanceChanged,
  type StanceMemory,
} from "../stance/stance.js";
import { modeChangedEvent } from "../stream/map-event.js";
import type { TurnInput, TurnResult, TutorSink } from "../domain/types.js";
import type { ResolvedDeps } from "./deps.js";
import { engineStep } from "./discovery-step.js";
import { fallback, type Finish } from "./finish.js";
import { loadFrame, type Frame } from "./frame.js";
import { interpret } from "./interpret.js";
import { clarify, explain, plan } from "./respond.js";
import { screenSafety } from "./safety.js";
import { evidenceTurn, settle } from "./settle.js";
import { TurnRun } from "./turn-run.js";
import { watchTurn } from "./watchers.js";

/** A control change moves a figure and asks nothing of the tutor: it is learner evidence only. */
const isEvidenceOnly = (input: TurnInput): boolean =>
  input.utterance.gesture?.kind === "control_change";

/**
 * This turn's stance from the thread's and the reading's (ADR-035). The turn decides and responds in it, and a change is
 * announced before any tutor speech so the person can correct it.
 */
async function readStance(
  run: TurnRun,
  frame: Frame,
  interpretation: Interpretation,
): Promise<{ readonly frame: Frame; readonly stance: StanceMemory }> {
  const prior = frame.state.engine?.stance ?? pendingStance(frame.state.mode);
  const reading = interpretation.stance;
  const stance = nextStance(prior, reading && isThreadMode(reading.mode) ? reading : undefined);
  if (stanceChanged(prior, stance)) {
    const previous = prior.source === "pending" ? undefined : prior.mode;
    await run.emit(modeChangedEvent(run.input.turnId, stance, previous));
  }
  return { frame: { ...frame, state: { ...frame.state, mode: stance.mode } }, stance };
}

/**
 * The declarative step graph of a turn (R-07 §3.2):
 *   interpret -> decide (pure code) -> clarify | explain | plan ∥ compose -> settle
 * Interpret and plan are the only serial model calls before the first `tutor.delta`.
 */
async function stages(run: TurnRun, loaded: Frame): Promise<Finish> {
  const screened = screenSafety(run);
  if (screened) return screened;
  const read = await interpret(run, loaded);
  if (!read.ok) return fallback(read.kind);
  const interpretation = read.output;
  const { frame, stance } = await readStance(run, loaded, interpretation);
  const input = {
    interpretation,
    utterance: run.input.utterance,
    state: frame.state,
    anchorSpec: frame.anchor?.spec,
  };
  const step = engineStep(input, decide(input), frame.state.engine ?? initialSnapshot());
  run.engine = { ...step.engine, stance };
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
    if (isEvidenceOnly(input)) return await evidenceTurn(run);
    frame = await loadFrame(run);
    const finish = await stages(run, frame);
    return await settle(run, frame, finish);
  } catch {
    return await settle(run, frame, fallback("provider_down"));
  } finally {
    stop();
  }
}
