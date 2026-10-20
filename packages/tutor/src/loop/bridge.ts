import type { Interpretation } from "@aporia/core/generated";
import type { Decision } from "../engine/decide.js";
import { sourceOf, type Frame } from "./frame.js";
import { planTask } from "../tasks/registry.js";
import { deltaEvent, fallbackEvent, type FallbackReason } from "../stream/map-event.js";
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

const reasonOf = (reason: Cut["reason"]): FallbackReason => (reason === "aborted" || reason === "limit" ? "budget" : reason);

async function say(run: TurnRun, text: string): Promise<void> {
  run.spoken.push(text);
  run.deltas += 1;
  await run.emit(deltaEvent(run.turnId, text));
}

/** The same frame, with what was just said as the tutor's last line, so the bridge continues instead of repeating. */
function interrupted(run: TurnRun, frame: Frame): Frame {
  const recent = [
    ...frame.state.recent,
    { role: "learner" as const, text: run.input.utterance.text ?? "" },
    { role: "tutor" as const, text: `${run.spoken.join(" ")} [interrumpido]` },
  ];
  return { ...frame, state: { ...frame.state, recent } };
}

/** One short Socratic transition written by the model, spoken through the same gate and guards. True when something was said. */
async function ask(cut: Cut): Promise<boolean> {
  const { run, decision, interpretation } = cut;
  const frame = interrupted(run, cut.frame);
  const narrowed: Facing = { ...decision, constraints: { ...decision.constraints, allowedMoves: ["reflect_back"] } };
  const speaker = speakerFor(run, frame, narrowed, { maxSentences: BRIDGE_SENTENCES });
  const src = sourceOf(frame, { interpretation, constraints: narrowed.constraints, verifier: { result: decision.facts.verifier, truth: decision.facts.truth } });
  const task = planTask(["reflect_back"], frame.state.epistemicType);
  const out = await run.callStreaming(task, turnContext(run, frame, interpretation, narrowed), run.deps.assembler.assemble("plan.turn", src), async (name, value, index) => {
    if (name === "say" && index !== undefined) await speaker.sentence(String(value));
  });
  if (out.ok && speaker.offered === 0) await speaker.text(out.output.say);
  return (await speaker.finish()) === "spoken";
}

/**
 * Ends a turn whose stream was cut after speech started (soft deadline, late provider failure, guard block).
 * The sentence in flight is finished, then, unless the learner was already asked something, a model-written
 * Socratic transition follows if the call budget and time allow; otherwise the grounded closing of the fallback ladder.
 * Never a fixed template of ours: the closing text comes from the `texts` port, the same rung used before any speech.
 */
export async function bridge(cut: Cut): Promise<Finish> {
  const { run, interpretation, decision } = cut;
  run.resume();
  await cut.speaker.finish();
  const last = run.spoken.at(-1) ?? "";
  const done = fallback(cut.reason, interpretation, decision.facts);
  if (ENDS_ASKING.test(last) || run.abortKind !== "none") return done;
  await run.emit(fallbackEvent(run.turnId, reasonOf(cut.reason), BRIDGE_STRATEGY));
  const spoken = cut.mayAsk && !run.controller.signal.aborted ? await ask(cut).catch(() => false) : false;
  if (!spoken && !run.controller.signal.aborted) await say(run, run.deps.texts.socratic(run.input.utterance.lang, interpretation.prediction?.span));
  return done;
}
