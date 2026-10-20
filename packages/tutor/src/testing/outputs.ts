import type { Interpretation, Moment, SceneSpec, TurnPlan } from "@aporia/core/generated";
import { functionSpec } from "./specs.js";

type Draft = Omit<Interpretation, "utteranceId">;

export const interpretationOf = (over: Partial<Draft> = {}): Draft => ({
  intent: "question",
  confidence: 0.95,
  needsClarification: false,
  ...over,
});

export const planOf = (over: Partial<TurnPlan> = {}): TurnPlan => ({
  move: "elicit_prediction",
  rationale: "The learner asks; I invite a prediction before they look.",
  say: "Look at the figure calmly. What do you think will happen as the rectangles increase?",
  scene: null,
  strategyId: "predict_then_experiment",
  ...over,
});

export const newScene = (over: Partial<NonNullable<TurnPlan["scene"]>> = {}): NonNullable<TurnPlan["scene"]> => ({
  action: "new",
  intent: "see the Riemann sum grow",
  kind: "function",
  interactionKind: "slider",
  ...over,
});

export const draftOf = (spec: SceneSpec = functionSpec(), title = "Rectangle sum"): { spec: SceneSpec; title: string } => ({ spec, title });

export const summaryOf = (text = "The learner explores the Riemann sum."): object => ({
  established: [{ text, eventIds: ["t1:learner"] }],
  figRefs: [],
  misconceptions: [],
  openHypotheses: [],
  pendingQuestions: [],
});

export const assessmentOf = (): object => ({ coverage: [] });

export const explanationOf = (say = "The sum grows because each rectangle fits the curve better."): object => ({
  mechanism: [],
  reapply: { question: "And with the function x cubed?", set: { n: 8 } },
  say,
});

/** A stored moment the learner is looking at (focus mode). */
export const momentOf = (spec: SceneSpec = functionSpec(), id = "33333333-3333-4333-8333-333333333333"): Moment => ({
  id,
  sessionId: "11111111-1111-4111-8111-111111111111",
  threadId: "22222222-2222-4222-8222-222222222222",
  turnId: "turn-prev",
  createdAt: "1970-01-01T00:00:00.000Z",
  figNumber: 1,
  title: "Previous figure",
  spec,
  userParams: {},
});
