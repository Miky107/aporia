import { RUNTIME_POLICY } from "@aporia/core/generated";
import { createModelRuntime, createModelRegistry, policyFromGenerated, systemClock, type ModelProvider, type ModelRequest, type ModelRuntime } from "@aporia/model-runtime";
import { createScriptedProvider, failAttempt, errorOf, jsonAttempt, usage, type AttemptScript, type ScriptedProvider } from "@aporia/model-runtime/testing";
import { buildCatalog } from "../composition/model-runtime.js";

export type TaskKey = "interpret_utterance" | "plan_turn" | "compose_scene" | "explain_mechanism" | "summarize_thread" | "assess_justification";
export type Replies = Partial<Record<TaskKey, unknown>>;

export const INTERPRETATION = { intent: "question", confidence: 0.95, needsClarification: false };
export const PLAN = {
  move: "elicit_prediction",
  rationale: "The learner asks; invite them to predict before seeing.",
  say: "Take your time. What do you think will happen as the rectangles increase?",
  scene: null,
  strategyId: "predict_then_experiment",
};

const FRAGMENT = 64;
const taskOf = (req: ModelRequest): string => (req.output.kind === "json" ? req.output.name.replace(/^emit_/u, "") : "text");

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
export function createScriptedRuntime(replies: Replies = { interpret_utterance: INTERPRETATION, plan_turn: PLAN }): ScriptedRuntime {
  const catalog = buildCatalog({ profile: "default" });
  const registry = createModelRegistry(catalog);
  if (!registry.ok) throw new Error(registry.error.join("; "));
  const providers = Object.keys(catalog.providers).map((id) => createScriptedProvider({ id, clock: systemClock, script: (_call, req) => scriptFor(replies, req) }));
  const byId: ReadonlyMap<string, ModelProvider> = new Map(providers.map((provider) => [provider.id, provider]));
  return { runtime: createModelRuntime({ registry: registry.value, providers: byId, policy: policyFromGenerated(RUNTIME_POLICY) }), providers };
}
