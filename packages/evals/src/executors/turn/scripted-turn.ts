import { createHarness, type Scripts } from "@aporia/tutor/testing";
import type { TurnRunner } from "./turn-runner";
import { scriptKeyOf, utteranceOf } from "./utterance";

/**
 * The real tutor over memory ports and a scripted model runtime on a virtual clock: zero network.
 * The case's own task replies with the executor output (fixture or replay); every other task call fails,
 * so the loop takes whatever path it really takes without it. Events are recorded, never fabricated.
 */
export function createScriptedTurnRunner(): TurnRunner {
  return async (task, output, signal) => {
    const utterance = utteranceOf(task);
    const scripts = { [scriptKeyOf(task.task)]: [{ json: output }] } as Scripts;
    const harness = createHarness({ scripts, lang: utterance.lang });
    const { events } = await harness.turn(utterance.text ?? "", { utterance }, signal);
    return events.map((event) => event.event as string);
  };
}
