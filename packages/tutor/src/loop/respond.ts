import type { Interpretation, TurnPlan } from "@aporia/core/generated";
import type { Decision } from "../engine/decide.js";
import { composeScene } from "../scene/compose.js";
import type { SceneOutcome } from "../scene/types.js";
import { explainTaskFor, planTask } from "../tasks/registry.js";
import { bridge, type Facing } from "./bridge.js";
import { mechanismNotes } from "./explain-notes.js";
import { sourceOf, type Frame } from "./frame.js";
import { fallback, type Finish } from "./finish.js";
import { explainInput, sceneRequest, turnContext } from "./inputs.js";
import type { Speaker } from "./speaker.js";
import type { CallOutcome, TurnRun } from "./turn-run.js";
import { sayRequest, speakerFor, utter } from "./utter.js";

type PlanScene = NonNullable<TurnPlan["scene"]>;

/** Mechanism (at most 4), the explanation and the mandatory re-application question: more than a plain turn's three sentences. */
const EXPLAIN_SENTENCES = 9;
const NO_SCENE: SceneOutcome = { kind: "none", notes: [] };
const settled = <T,>(work: Promise<T>, otherwise: T): Promise<T> => work.catch(() => otherwise);
const domainOf = (frame: Frame): string | undefined => frame.state.epistemicType ?? frame.state.domain;

/** Reads a question, nothing else: no figure, no planner call. One model call in the whole turn. */
export async function clarify(run: TurnRun, frame: Frame, interpretation: Interpretation, decision: Extract<Decision, { kind: "clarify" }>): Promise<Finish> {
  const text = interpretation.clarificationHint ?? decision.hint ?? run.deps.texts.socratic(run.input.utterance.lang);
  const said = await utter(run, sayRequest(run, frame, decision, { text }));
  if (said !== "spoken") return fallback(said === "blocked" ? "guard" : "aborted", interpretation, decision.facts);
  return { kind: "done", move: "clarify", text, scene: undefined, interpretation, facts: decision.facts };
}

/** What a streamed call leaves when it did not end well: a bridge if speech started, the plain fallback if not. */
async function unfinished(ctx: { run: TurnRun; frame: Frame; interpretation: Interpretation; decision: Facing; speaker: Speaker }, out: CallOutcome<unknown> | undefined, said: string): Promise<Finish> {
  const { run, interpretation, decision } = ctx;
  const reason = out && !out.ok ? out.kind : said === "blocked" ? "guard" : "invalid_output";
  if (run.deltas === 0 || run.abortKind !== "none") return fallback(reason, interpretation, decision.facts);
  return bridge({ ...ctx, reason, mayAsk: said !== "blocked" });
}

/** Top of the help ladder: the planner is skipped and `explain.mechanism` answers over the figure being looked at. */
export async function explain(run: TurnRun, frame: Frame, interpretation: Interpretation, decision: Facing): Promise<Finish> {
  const input = explainInput(run, frame, interpretation);
  if (!input) return plan(run, frame, interpretation, { ...decision, kind: "plan" });
  const assembled = run.deps.assembler.assemble("explain.mechanism", sourceOf(frame, { interpretation, constraints: decision.constraints }));
  const speaker = speakerFor(run, frame, decision, { maxSentences: EXPLAIN_SENTENCES });
  const ctx = { run, frame, interpretation, decision, speaker };
  const streamed = { mechanism: 0, say: 0 };
  const out = await run.callStreaming(explainTaskFor(domainOf(frame)), input, assembled, async (name, value, index) => {
    if (name === "mechanism" && index !== undefined) {
      streamed.mechanism += 1;
      await speaker.sentence((value as { say: string }).say);
    }
    if (name === "say" && index !== undefined) {
      streamed.say += 1;
      await speaker.sentence(String(value));
    }
  });
  if (!out.ok) return unfinished(ctx, out, "");
  const { mechanism, say, reapply } = out.output;
  if (streamed.mechanism === 0) for (const step of mechanism) await speaker.sentence(step.say);
  if (streamed.say === 0) await speaker.text(say);
  await speaker.sentence(reapply.question);
  const said = await speaker.finish();
  if (said !== "spoken") return unfinished(ctx, undefined, said);
  const { output } = out;
  return { kind: "done", move: "explain", text: output.say, scene: undefined, interpretation, facts: decision.facts, notes: mechanismNotes(run.turnId, frame.anchor, output) };
}

/** Second serial call: plan.turn. `scene` closes before `say`, so compose.scene runs concurrently with the reply. */
export async function plan(run: TurnRun, frame: Frame, interpretation: Interpretation, decision: Facing): Promise<Finish> {
  const src = sourceOf(frame, { interpretation, constraints: decision.constraints, verifier: { result: decision.facts.verifier, truth: decision.facts.truth } });
  const assembled = run.deps.assembler.assemble("plan.turn", src);
  let scene: Promise<SceneOutcome> | undefined;
  let strategyId: string | undefined;
  const startScene = (wanted: PlanScene | null): void => {
    if (wanted && !scene) scene = settled(composeScene(run, { request: sceneRequest(frame, wanted, strategyId), anchor: frame.anchor, src }), NO_SCENE);
  };
  const speaker = speakerFor(run, frame, decision, { scene: () => scene });
  const ctx = { run, frame, interpretation, decision, speaker };
  const out = await run.callStreaming(planTask(decision.constraints.allowedMoves, domainOf(frame)), turnContext(run, frame, interpretation, decision), assembled, async (name, value, index) => {
    if (name === "strategyId") strategyId = String(value);
    if (name === "scene") startScene(value as PlanScene | null);
    if (name === "say" && index !== undefined) await speaker.sentence(String(value));
  });
  if (!out.ok) return unfinished(ctx, out, "");
  startScene(out.output.scene);
  if (speaker.offered === 0) await speaker.text(out.output.say);
  const said = await speaker.finish();
  if (said !== "spoken") return unfinished(ctx, undefined, said);
  const outcome = scene ? await scene : undefined;
  return { kind: "done", move: out.output.move, text: out.output.say, scene: outcome, interpretation, facts: decision.facts, epistemicType: out.output.epistemicType };
}
