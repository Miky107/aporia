import type { Interpretation, TurnPlan } from "@aporia/core/generated";
import type { Decision } from "../engine/decide.js";
import { composeScene } from "../scene/compose.js";
import type { SceneOutcome } from "../scene/types.js";
import type { Grounding } from "../text/grounding.js";
import { explainTaskFor, planTask } from "../tasks/registry.js";
import { bridge, type Facing } from "./bridge.js";
import { mechanismNotes } from "./explain-notes.js";
import { sourceOf, type Frame } from "./frame.js";
import { fallback, type Finish } from "./finish.js";
import { explainInput, sceneRequest, turnContext } from "./inputs.js";
import type { Speaker } from "./speaker.js";
import type { CallOutcome, FieldHandler, TurnRun } from "./turn-run.js";
import { sayRequest, speakerFor, utter } from "./utter.js";

type PlanScene = NonNullable<TurnPlan["scene"]>;

/** Mechanism (at most 4), the explanation and the mandatory re-application question: more than a plain turn's three sentences. */
const EXPLAIN_SENTENCES = 9;
const NO_SCENE: SceneOutcome = { kind: "none", notes: [] };
const settled = <T>(work: Promise<T>, otherwise: T): Promise<T> => work.catch(() => otherwise);
const domainOf = (frame: Frame): string | undefined =>
  frame.state.epistemicType ?? frame.state.domain;

/**
 * Reads a question, nothing else: no figure, no planner call. One model call in the whole turn. Without a question from the
 * model there is nothing to say, so the turn ends as a fallback with no speech.
 */
export async function clarify(
  run: TurnRun,
  frame: Frame,
  interpretation: Interpretation,
  decision: Extract<Decision, { kind: "clarify" }>,
): Promise<Finish> {
  const text = interpretation.clarificationHint ?? decision.hint;
  if (!text) return fallback("invalid_output", interpretation, decision.facts);
  const said = await utter(run, sayRequest(run, frame, decision, { text }));
  if (said !== "spoken")
    return fallback(said === "blocked" ? "guard" : "aborted", interpretation, decision.facts);
  return {
    kind: "done",
    move: "clarify",
    text,
    scene: undefined,
    interpretation,
    facts: decision.facts,
  };
}

/** What a streamed call leaves when it did not end well: a bridge if speech started, the plain fallback if not. */
async function unfinished(
  ctx: {
    run: TurnRun;
    frame: Frame;
    interpretation: Interpretation;
    decision: Facing;
    speaker: Speaker;
  },
  out: CallOutcome<unknown> | undefined,
  said: string,
): Promise<Finish> {
  const { run, interpretation, decision } = ctx;
  const reason = out && !out.ok ? out.kind : said === "blocked" ? "guard" : "invalid_output";
  if (run.deltas === 0 || run.abortKind !== "none")
    return fallback(reason, interpretation, decision.facts);
  return bridge({ ...ctx, reason, mayAsk: said !== "blocked" });
}

/** Top of the help ladder: the planner is skipped and `explain.mechanism` answers over the figure being looked at. */
export async function explain(
  run: TurnRun,
  frame: Frame,
  interpretation: Interpretation,
  decision: Facing,
): Promise<Finish> {
  const input = explainInput(run, frame);
  if (!input) return plan(run, frame, interpretation, { ...decision, kind: "plan" });
  const assembled = run.deps.assembler.assemble(
    "explain.mechanism",
    sourceOf(frame, { interpretation, constraints: decision.constraints }),
  );
  const speaker = speakerFor(run, frame, decision, { maxSentences: EXPLAIN_SENTENCES });
  const ctx = { run, frame, interpretation, decision, speaker };
  const streamed = { mechanism: 0, say: 0 };
  const out = await run.callStreaming(
    explainTaskFor(domainOf(frame)),
    input,
    assembled,
    async (name, value, index) => {
      if (name === "mechanism" && index !== undefined) {
        streamed.mechanism += 1;
        await speaker.sentence((value as { say: string }).say);
      }
      if (name === "say" && index !== undefined) {
        streamed.say += 1;
        await speaker.sentence(String(value));
      }
    },
  );
  if (!out.ok) return unfinished(ctx, out, "");
  const { mechanism, say, reapply } = out.output;
  if (streamed.mechanism === 0) for (const step of mechanism) await speaker.sentence(step.say);
  if (streamed.say === 0) await speaker.text(say);
  await speaker.sentence(reapply.question);
  const said = await speaker.finish();
  if (said !== "spoken") return unfinished(ctx, undefined, said);
  const { output } = out;
  return {
    kind: "done",
    move: "explain",
    text: output.say,
    scene: undefined,
    interpretation,
    facts: decision.facts,
    notes: mechanismNotes(run.turnId, frame.anchor, output),
  };
}

/** Moves that need a figure of their own: shift_scene changes the representation. teach and answer may be text-only (ADR-035). */
const SCENE_MOVES: ReadonlySet<string> = new Set(["shift_scene"]);
/** A teaching or answering turn explains (up to four sentences) before its question, if it has one. */
const TEACH_SENTENCES = 4;

function fallbackScene(run: TurnRun, frame: Frame, interpretation: Interpretation): PlanScene {
  const topic =
    interpretation.missingTerm ?? frame.state.objective ?? run.input.utterance.text ?? "";
  return { action: "new", kind: "custom", intent: `overview diagram of ${topic}`.slice(0, 160) };
}

/** What the streamed plan has delivered so far. The scene starts from whichever of these have arrived. */
interface PlanProgress {
  scene?: Promise<SceneOutcome>;
  strategyId?: string;
  move?: string;
  representation?: TurnPlan["representation"];
  fit?: string;
  /** The concepts the closing question relies on (grounding); absent until the planner declares them. */
  asks?: readonly string[] | undefined;
  /** The concept ids of the planned scene: shown to the person, so they count as introduced. */
  conceptIds?: readonly string[] | undefined;
}

/** The grounding the speaker checks each question against, once the plan has declared its `asks`. */
const groundingOf = (progress: PlanProgress): Grounding | undefined =>
  progress.asks === undefined
    ? undefined
    : { asks: progress.asks, conceptIds: progress.conceptIds };

/** The plan call's inputs that a scene needs, bundled so the helpers stay within four parameters. */
interface PlanTurn {
  run: TurnRun;
  frame: Frame;
  interpretation: Interpretation;
  decision: Facing;
  src: ReturnType<typeof sourceOf>;
}

/** Starts the scene once: the planned one, or a fallback figure when the move or the constraints require one. */
function startPlannedScene(progress: PlanProgress, turn: PlanTurn, wanted: PlanScene | null): void {
  const { run, frame, interpretation, decision, src } = turn;
  const required =
    decision.constraints.sceneRequired === true ||
    (progress.move !== undefined && SCENE_MOVES.has(progress.move));
  const chosen = wanted ?? (required ? fallbackScene(run, frame, interpretation) : null);
  if (chosen && !progress.scene)
    progress.scene = settled(
      composeScene(run, {
        request: sceneRequest(frame, chosen, {
          strategyId: progress.strategyId,
          representation: progress.representation,
          fit: progress.fit,
        }),
        anchor: frame.anchor,
        src,
      }),
      NO_SCENE,
    );
}

/** Copies the plain (whole-field) planner values into progress as they stream. */
function recordField(progress: PlanProgress, name: string, value: unknown, index?: number): void {
  if (name === "move") progress.move = String(value);
  if (name === "strategyId") progress.strategyId = String(value);
  if (name === "representation") progress.representation = value as TurnPlan["representation"];
  if (name === "fit") progress.fit = String(value);
  if (name === "asks" && index === undefined) progress.asks = value as readonly string[];
}

/** Routes each streamed planner field: the scene's fields are kept, and each `say` line is spoken as it closes. */
function planFields(progress: PlanProgress, turn: PlanTurn, speaker: Speaker): FieldHandler {
  return async (name, value, index) => {
    recordField(progress, name, value, index);
    if (name === "scene") {
      startPlannedScene(progress, turn, value as PlanScene | null);
      progress.conceptIds = (value as PlanScene | null)?.conceptIds;
    }
    if (name === "say" && index !== undefined) await speaker.sentence(String(value));
  };
}

/** Second serial call: plan.turn. `scene` closes before `say`, so compose.scene runs concurrently with the reply. */
export async function plan(
  run: TurnRun,
  frame: Frame,
  interpretation: Interpretation,
  decision: Facing,
): Promise<Finish> {
  const src = sourceOf(frame, {
    interpretation,
    constraints: decision.constraints,
    verifier: { result: decision.facts.verifier, truth: decision.facts.truth },
  });
  const assembled = run.deps.assembler.assemble("plan.turn", src);
  const progress: PlanProgress = {};
  const turn: PlanTurn = { run, frame, interpretation, decision, src };
  const { allowedMoves } = decision.constraints;
  const longForm = allowedMoves.includes("teach") || allowedMoves.includes("answer");
  const speaker = speakerFor(run, frame, decision, {
    scene: () => progress.scene,
    grounding: () => groundingOf(progress),
    ...(longForm ? { maxSentences: TEACH_SENTENCES } : {}),
  });
  const ctx = { run, frame, interpretation, decision, speaker };
  const out = await run.callStreaming(
    planTask(decision.constraints.allowedMoves, domainOf(frame)),
    turnContext(run, frame, interpretation, decision),
    assembled,
    planFields(progress, turn, speaker),
  );
  if (!out.ok) return unfinished(ctx, out, "");
  progress.move = out.output.move;
  progress.asks ??= out.output.asks;
  startPlannedScene(progress, turn, out.output.scene);
  if (speaker.offered === 0) await speaker.text(out.output.say);
  const said = await speaker.finish();
  if (said !== "spoken") return unfinished(ctx, undefined, said);
  const outcome = progress.scene ? await progress.scene : undefined;
  return {
    kind: "done",
    move: out.output.move,
    text: out.output.say,
    scene: outcome,
    interpretation,
    facts: decision.facts,
    epistemicType: out.output.epistemicType,
  };
}
