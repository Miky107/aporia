import type { Interpretation } from "@aporia/core/generated";
import { interpretTask } from "../tasks/registry.js";
import { interpretationEvent } from "../stream/map-event.js";
import type { CallOutcome } from "./turn-run.js";
import { sourceOf, type Frame } from "./frame.js";
import { interpretInput } from "./inputs.js";
import type { TurnRun } from "./turn-run.js";

/** First serial call of the turn: reads the learner's utterance into a typed Interpretation and announces it. */
export async function interpret(run: TurnRun, frame: Frame): Promise<CallOutcome<Interpretation>> {
  const assembled = run.deps.assembler.assemble("interpret.utterance", sourceOf(frame));
  const out = await run.call(interpretTask, interpretInput(run, frame), assembled);
  if (!out.ok) return out;
  const interpretation: Interpretation = { ...out.output, utteranceId: `${run.turnId}:u` };
  await run.emit(interpretationEvent(run.turnId, interpretation));
  return { ok: true, output: interpretation };
}
