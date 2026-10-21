import { PRIMITIVES } from "@aporia/core/generated";
import type {
  ExplainContext,
  Interpretation,
  InterpretInput,
  SceneRequest,
  TurnContext,
  TurnPlan,
} from "@aporia/core/generated";
import type { Decision } from "../engine/decide.js";
import { revealsTruth } from "../engine/reveal.js";
import { modeOf } from "../stance/stance.js";
import type { Frame } from "./frame.js";
import type { TurnRun } from "./turn-run.js";

const MAX_RECENT = 4;

/** Drops `undefined` members: the generated schemas are strict about optional properties. */
export function compact<T extends object>(value: { [K in keyof T]: T[K] | undefined }): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const momentRef = (frame: Frame): { figNumber: number; title: string } | undefined =>
  frame.anchor ? { figNumber: frame.anchor.figNumber ?? 1, title: frame.anchor.title } : undefined;

export function interpretInput(run: TurnRun, frame: Frame): InterpretInput {
  const question = frame.state.pendingQuestion ? frame.anchor?.spec.question : undefined;
  return compact<InterpretInput>({
    utterance: run.input.utterance,
    moment: momentRef(frame),
    question: question
      ? compact({
          text: question.text,
          expects: compact({ kind: question.expects.kind, unit: question.expects.unit }),
        })
      : undefined,
    thread: compact({
      mode: modeOf(frame.state.engine?.stance?.mode ?? frame.state.mode),
      objective: frame.state.objective?.slice(0, 500),
    }),
  });
}

export function turnContext(
  run: TurnRun,
  frame: Frame,
  interpretation: Interpretation,
  decision: Exclude<Decision, { kind: "clarify" }>,
): TurnContext {
  const { state } = frame;
  const { facts, constraints } = decision;
  return compact<TurnContext>({
    activity: { hasResponse: facts.hasResponse },
    catalogExcerpt: Object.keys(PRIMITIVES),
    constraints: compact({
      ...constraints,
      allowedMoves: [...constraints.allowedMoves],
      autonomy: state.learner.autonomy,
    }),
    interpretation,
    lang: run.input.utterance.lang,
    modality: run.input.utterance.modality,
    moment: momentRef(frame),
    objective: state.objective,
    previous: compact({ interpretation: state.previousInterpretation, move: state.previousMove }),
    progression: frame.excerpt,
    recentTurns: state.recent.slice(-MAX_RECENT),
    thread: compact({
      domain: state.domain,
      epistemicType: state.epistemicType,
      mode: state.mode,
      summary: state.summary,
    }),
    utterance: { text: run.input.utterance.text ?? "" },
    verifier: {
      result: facts.verifier,
      ...(revealsTruth(constraints) && facts.truth ? { truth: facts.truth } : {}),
    },
  });
}

export function explainInput(run: TurnRun, frame: Frame): ExplainContext | undefined {
  if (!frame.anchor) return undefined;
  const { state } = frame;
  return compact<ExplainContext>({
    lang: run.input.utterance.lang,
    modality: run.input.utterance.modality,
    objective: state.objective,
    spec: frame.anchor.spec,
    thread: { domain: state.domain },
    utterance: { text: run.input.utterance.text ?? "" },
  });
}

/** What the planner chose around the scene (ADR-035): the strategy, the representation that fits, and why. */
export interface PlanShape {
  readonly strategyId?: string | undefined;
  readonly representation?: TurnPlan["representation"] | undefined;
  readonly fit?: string | undefined;
}

export function sceneRequest(
  frame: Frame,
  plan: NonNullable<TurnPlan["scene"]>,
  shape: PlanShape,
): SceneRequest {
  return compact<SceneRequest>({
    action: plan.action,
    anchor:
      plan.action === "patch_anchor" && frame.anchor
        ? { figNumber: frame.anchor.figNumber ?? 1, spec: frame.anchor.spec }
        : undefined,
    conceptIds: plan.conceptIds,
    epistemicType: frame.state.epistemicType,
    fit: shape.fit,
    intent: plan.intent,
    interactionKind: plan.interactionKind,
    kind: plan.kind,
    representation: shape.representation,
    strategyId: shape.strategyId,
    template: plan.template,
  });
}
