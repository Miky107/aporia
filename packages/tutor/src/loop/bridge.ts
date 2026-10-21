import type { Interpretation } from "@aporia/core/generated";
import type { Decision } from "../engine/decide.js";
import { sourceOf, type Frame } from "./frame.js";
import { planTask } from "../tasks/registry.js";
import { fallbackEvent, type FallbackReason } from "../stream/map-event.js";
import { fallback, type Finish } from "./finish.js";
import { turnContext } from "./inputs.js";
import type { Speaker } from "./speaker.js";
import type { TurnRun } from "./turn-run.js";
import { speakerFor } from "./utter.js";

export type Facing = Exclude<Decision, { kind: "clarify" }>;

/** The turn was cut after some text was already spoken: how it ends is decided here. */
export interface Cut {
  readonly run: TurnRun;
  readonly frame: Frame;
  readonly interpretation: Interpretation;
  readonly decision: Facing;
  /** Speaker of the cut reply; its in-flight sentence is finished first. */
  readonly speaker: Speaker;
  readonly reason: FallbackReason | "aborted" | "limit";
  /** False when the cut came from the guard: nothing more is asked of a model that just leaked. */
  readonly mayAsk: boolean;
}

const BRIDGE_STRATEGY = "socratic_bridge";
const ENDS_ASKING = /\?["'”»)\]]*$/;
const BRIDGE_SENTENCES = 2;

const reasonOf = (reason: Cut["reason"]): FallbackReason =>
  reason === "aborted" || reason === "limit" ? "budget" : reason;

/** The same frame, with what was just said as the tutor's last line, flagged as cut, so the bridge continues instead of repeating. */
function interrupted(run: TurnRun, frame: Frame): Frame {
  const recent = [
    ...frame.state.recent,
    { role: "learner" as const, text: run.input.utterance.text ?? "" },
    { role: "tutor" as const, text: run.spoken.join(" "), interrupted: true },
  ];
  return { ...frame, state: { ...frame.state, recent } };
}

/** One short Socratic transition written by the model, spoken through the same gate and guards. */
async function ask(cut: Cut): Promise<void> {
  const { run, decision, interpretation } = cut;
  const frame = interrupted(run, cut.frame);
  const narrowed: Facing = {
    ...decision,
    constraints: { ...decision.constraints, allowedMoves: ["reflect_back"] },
  };
  const speaker = speakerFor(run, frame, narrowed, { maxSentences: BRIDGE_SENTENCES });
  const src = sourceOf(frame, {
    interpretation,
    constraints: narrowed.constraints,
    verifier: { result: decision.facts.verifier, truth: decision.facts.truth },
  });
  const task = planTask(["reflect_back"], frame.state.epistemicType);
  const out = await run.callStreaming(
    task,
    turnContext(run, frame, interpretation, narrowed),
    run.deps.assembler.assemble("plan.turn", src),
    async (name, value, index) => {
      if (name === "say" && index !== undefined) await speaker.sentence(String(value));
    },
  );
  if (out.ok && speaker.offered === 0) await speaker.text(out.output.say);
  await speaker.finish();
}

/**
 * Ends a turn whose stream was cut after speech started (soft deadline, late provider failure, guard block).
 * The sentence in flight is finished, then, unless the learner was already asked something, a model-written
 * Socratic transition follows if the call budget and time allow. If the model cannot ask, the turn ends where the
 * speech already given ends: no line of ours is added.
 */
export async function bridge(cut: Cut): Promise<Finish> {
  const { run, interpretation, decision } = cut;
  run.resume();
  await cut.speaker.finish();
  const last = run.spoken.at(-1) ?? "";
  const done = fallback(cut.reason, interpretation, decision.facts);
  if (ENDS_ASKING.test(last) || run.abortKind !== "none") return done;
  await run.emit(fallbackEvent(run.turnId, reasonOf(cut.reason), BRIDGE_STRATEGY));
  if (cut.mayAsk && !run.controller.signal.aborted) await ask(cut).catch(() => undefined);
  return done;
}
