import { advance, admittedMoves } from "../discovery/machine.js";
import { narrowMoves } from "../discovery/narrow.js";
import type { EngineSnapshot } from "../discovery/snapshot.js";
import { scopeOf, type DecideInput, type Decision } from "../engine/decide.js";

export interface EngineStep {
  readonly decision: Decision;
  readonly engine: EngineSnapshot;
}

/**
 * Pure: one discovery transition for this turn, then the planner's moves narrowed to what the state admits (SPEC-05 §1, ADR-039).
 * A clarify turn repairs a reading and leaves the machine where it stands; an explain decision advances but is not narrowed.
 */
export function engineStep(
  input: DecideInput,
  decision: Decision,
  prior: EngineSnapshot,
): EngineStep {
  if (decision.kind === "clarify") return { decision, engine: prior };
  const scope = {
    ...scopeOf(input, decision.facts),
    stuckCounter: decision.facts.stuckCounter,
    verifier: decision.facts.verifier,
  };
  const engine = advance(prior, scope);
  if (decision.kind === "explain") return { decision, engine };
  const allowedMoves = narrowMoves(decision.constraints.allowedMoves, admittedMoves(engine));
  return {
    decision: { ...decision, constraints: { ...decision.constraints, allowedMoves } },
    engine,
  };
}
