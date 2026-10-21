import { RUNTIME_POLICY } from "@aporia/core/generated";
import {
  createModelRuntime,
  createModelRegistry,
  policyFromGenerated,
  systemClock,
  type ModelProvider,
  type ModelRequest,
  type ModelRuntime,
} from "@aporia/model-runtime";
import {
  createScriptedProvider,
  failAttempt,
  errorOf,
  jsonAttempt,
  usage,
  type AttemptScript,
  type ScriptedProvider,
} from "@aporia/model-runtime/testing";
import { buildCatalog } from "../composition/model-runtime.js";

/** Task keys are the runtime's output names: the task id with dots as underscores. */
export type TaskKey =
  | "interpret_utterance"
  | "plan_turn"
  | "compose_scene"
  | "explain_mechanism"
  | "summarize_thread"
  | "assess_justification"
  | "notebook_summary"
  | "retention_question"
  | "retention_interpret"
  | "retention_reply"
  | "challenge_write"
  | "challenge_interpret"
  | "challenge_reply";
export type Replies = Partial<Record<TaskKey, unknown>>;

export const INTERPRETATION = { intent: "question", confidence: 0.95, needsClarification: false };
/** A partial, unsure answer: graded internally, so the review item is rescheduled and the reply is a follow-up. */
export const RETENTION_INTERPRETATION = {
  outcome: "partial",
  certainty: "low",
  span: null,
  needsClarification: false,
  clarificationHint: null,
};
export const RETENTION_QUESTION = {
  question: "If you use more rectangles, what happens to the sum? Say what you expect and why.",
};
export const RETENTION_REPLY = {
  reply:
    "You tie the steps to how well they fit the curve. Next, look at what happens to the heights when n doubles.",
};
/** A partial attempt with no number: rescheduled, recorded as evidence, and replied to with what to look at next. */
export const CHALLENGE_INTERPRETATION = {
  outcome: "partial",
  certainty: "medium",
  criteriaMet: [0],
  needsClarification: false,
  clarificationHint: null,
  span: null,
  step: null,
  stuck: false,
  unit: null,
  value: null,
};
export const CHALLENGE_REPLY = {
  move: "note_on_work",
  reply: "You set up the comparison first. Next, look at what changes when the interval doubles.",
};
export const PLAN = {
  move: "elicit_prediction",
  rationale: "The learner asks; invite them to predict before seeing.",
  say: "Take your time. What do you think will happen as the rectangles increase?",
  scene: null,
  strategyId: "predict_then_experiment",
};
const DEFAULT_REPLIES: Replies = {
  interpret_utterance: INTERPRETATION,
  plan_turn: PLAN,
  retention_question: RETENTION_QUESTION,
  retention_interpret: RETENTION_INTERPRETATION,
  retention_reply: RETENTION_REPLY,
  challenge_interpret: CHALLENGE_INTERPRETATION,
  challenge_reply: CHALLENGE_REPLY,
};

const FRAGMENT = 64;
const taskOf = (req: ModelRequest): string =>
  req.output.kind === "json" ? req.output.name.replace(/^emit_/u, "") : "text";

function scriptFor(replies: Replies, req: ModelRequest): AttemptScript {
  const reply = replies[taskOf(req) as TaskKey];
  if (reply === undefined) return failAttempt(errorOf("server"));
  return jsonAttempt(JSON.stringify(reply), FRAGMENT, usage(120, 60));
}

export interface ScriptedRuntime {
  readonly runtime: ModelRuntime;
  readonly providers: readonly ScriptedProvider[];
}

/** The real generated catalog and router, with every provider replaced by one that answers per task from `replies`. */
export function createScriptedRuntime(replies: Replies = DEFAULT_REPLIES): ScriptedRuntime {
  const catalog = buildCatalog({ profile: "default" });
  const registry = createModelRegistry(catalog);
  if (!registry.ok) throw new Error(registry.error.join("; "));
  const providers = Object.keys(catalog.providers).map((id) =>
    createScriptedProvider({
      id,
      clock: systemClock,
      script: (_call, req) => scriptFor(replies, req),
    }),
  );
  const byId: ReadonlyMap<string, ModelProvider> = new Map(
    providers.map((provider) => [provider.id, provider]),
  );
  return {
    runtime: createModelRuntime({
      registry: registry.value,
      providers: byId,
      policy: policyFromGenerated(RUNTIME_POLICY),
    }),
    providers,
  };
}
