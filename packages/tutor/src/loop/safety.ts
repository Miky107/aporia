import type { Interpretation } from "@aporia/core/generated";
import type { SafetyVerdict } from "../safety/port.js";
import type { Finish } from "./finish.js";
import type { TurnRun } from "./turn-run.js";

type Routed = Exclude<SafetyVerdict, { kind: "clear" }>;

/** How each verdict reads and closes: the reading goes into the interpretation, the move is what the turn did. */
const ROUTE: Readonly<Record<Routed["kind"], { readonly intent: Interpretation["intent"]; readonly move: "close" | "answer_briefly" }>> = {
  crisis: { intent: "safety_concern", move: "close" },
  redirect: { intent: "unsafe", move: "answer_briefly" },
};

const textOf = (run: TurnRun, verdict: Routed): string =>
  verdict.kind === "crisis" ? run.deps.texts.crisis(run.input.utterance.lang, run.deps.region) : run.deps.texts.redirect(run.input.utterance.lang);

/** First stage of a turn, before any model call. A clear utterance returns undefined and the turn goes on to `interpret`. */
export function screenSafety(run: TurnRun): Finish | undefined {
  const verdict = run.deps.safety.screen({ text: run.input.utterance.text ?? "", lang: run.input.utterance.lang });
  if (verdict.kind === "clear") return undefined;
  const route = ROUTE[verdict.kind];
  return {
    kind: "safety",
    category: verdict.category,
    move: route.move,
    text: textOf(run, verdict),
    interpretation: { intent: route.intent, confidence: 1, needsClarification: false, utteranceId: `${run.turnId}:u` },
  };
}
