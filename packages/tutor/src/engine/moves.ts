import { MOVE_FILTERS, TurnPlanSchema } from "@aporia/core/generated";
import type { Interpretation } from "@aporia/core/generated";
import type { EngineMove, Move } from "../domain/types.js";
import { compileExpression, type Predicate, type Scope } from "./expr.js";

export const PLANNER_MOVES: readonly Move[] = TurnPlanSchema.shape.move.options;

type Intent = Interpretation["intent"];

/** Moves each reading of the learner makes sense for, before policy filters. `explain` is engine-only (help ladder top). */
const ALL: readonly EngineMove[] = [...PLANNER_MOVES, "explain"];
export const INTENT_MOVES: Readonly<Record<Intent, readonly EngineMove[]>> = {
  safety_concern: ["answer_briefly", "close"],
  unsafe: ["answer_briefly", "close"],
  off_topic: ["answer_briefly", "reflect_back", "elicit_prediction"],
  meta: ["answer_briefly", "reflect_back", "teach", "elicit_prediction", "answer", "note_on_work"],
  request_hint: ["hint", "teach", "shift_scene", "explain", "answer"],
  navigate_moment: ["answer_briefly", "contrast"],
  question: [
    "teach",
    "answer",
    "answer_briefly",
    "hint",
    "elicit_prediction",
    "contrast",
    "explain",
  ],
  prediction: ALL,
  justification: ALL,
  correction: ALL,
  unclear: ALL,
};

interface CompiledFilter {
  readonly id: string;
  readonly when: Predicate;
  readonly action: "forbid_moves" | "only_moves";
  readonly moves: ReadonlySet<string>;
}

const FILTERS: readonly CompiledFilter[] = Object.entries(MOVE_FILTERS).map(([id, f]) => ({
  id,
  when: compileExpression(f.when),
  action: f.then.action,
  moves: new Set<string>(f.then.moves),
}));

export interface FilterOutcome {
  readonly moves: readonly EngineMove[];
  readonly applied: readonly string[];
}

/**
 * Applies the declarative MOVE_FILTERS to the intent-narrowed set. Forbids always win; an `only_moves` filter that would
 * empty the set is ignored so a safety reading can never be forced into an unrelated move.
 */
export function filterMoves(base: readonly EngineMove[], scope: Scope): FilterOutcome {
  const active = FILTERS.filter((f) => f.when(scope));
  const forbidden = new Set(
    active.filter((f) => f.action === "forbid_moves").flatMap((f) => [...f.moves]),
  );
  let moves = base.filter((m) => !forbidden.has(m));
  for (const only of active.filter((f) => f.action === "only_moves")) {
    const kept = moves.filter((m) => only.moves.has(m));
    if (kept.length > 0) moves = kept;
  }
  return { moves: moves.length > 0 ? moves : ["reflect_back"], applied: active.map((f) => f.id) };
}
