import type { AssembledContext } from "@aporia/model-runtime";
import { rec, type Rec } from "./access";
import { assemble } from "./blocks";

/** Context block id -> case-context keys that may carry it (first present wins). Declarative per task. */
const BLOCK_SOURCES: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "interpret.utterance": {
    "moment.card": ["moment.card", "moment"],
    "previous.interpretation": ["previous.interpretation", "previous"],
    "recent.turns": ["recent.turns", "turns"],
  },
  "plan.turn": {
    constraints: ["constraints"],
    interpretation: ["interpretation"],
    "learner.excerpt": ["learner.excerpt", "learner"],
    "memory.recalled": ["memory.recalled", "memory"],
    "moment.card": ["moment.card", "moment"],
    objective: ["objective"],
    "recent.turns": ["recent.turns", "turns"],
    "thread.summary": ["thread.summary", "summary"],
    "verifier.result": ["verifier.result", "verifier"],
  },
  "compose.scene": { "learner.excerpt": ["learner.excerpt", "learner"] },
  "explain.mechanism": {
    "interpretation.history": ["interpretation.history", "interpretations"],
    "learner.excerpt": ["learner.excerpt", "learner"],
    "moment.spec": ["moment.spec", "moment"],
    objective: ["objective"],
  },
  "summarize.thread": { "moment.card": ["moment.card", "moment"], objective: ["objective"] },
};

const firstPresent = (source: Rec, keys: readonly string[]): unknown => keys.map((key) => source[key]).find((value) => value !== undefined);

/** Assembled context for one case: the task's blocks, filled from `context`, then from `input` as a fallback. */
export function contextFor(task: string, input: unknown, context: unknown): AssembledContext {
  const sources = BLOCK_SOURCES[task] ?? {};
  const [ctx, inp] = [rec(context), rec(input)];
  const entries = Object.entries(sources).map(([id, keys]) => [id, firstPresent(ctx, keys) ?? firstPresent(inp, keys)] as const);
  return assemble(Object.fromEntries(entries));
}
