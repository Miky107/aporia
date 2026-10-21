import { DISCOVERY_POLICY } from "@aporia/core/generated";
import type { Move } from "../domain/types.js";
import { compileExpression, type Predicate, type Scope } from "../engine/expr.js";
import { PLANNER_MOVES } from "../engine/moves.js";
import type { DiscoveryStateName, EngineSnapshot } from "./snapshot.js";

interface Hop {
  readonly from: "*" | readonly DiscoveryStateName[];
  readonly to: DiscoveryStateName;
  readonly when: Predicate;
}

/** Transitions in contract order: the first one whose source and condition hold fires (SPEC-05 §1). Compiled once. */
const HOPS: readonly Hop[] = DISCOVERY_POLICY.transitions.map((t) => ({
  from: t.from,
  to: t.to,
  when: compileExpression(t.when),
}));

const exitCount = (state: DiscoveryStateName): number => {
  const def = DISCOVERY_POLICY.states[state];
  return "exits" in def ? def.exits.length : 0;
};

const enter = (state: DiscoveryStateName): EngineSnapshot => ({
  state,
  turnsInState: 0,
  exitStep: 0,
});

/** Staying put: one more turn in the state, and in aporia the next exit, held at the last one (SPEC-05 §6). */
function stay(snapshot: EngineSnapshot): EngineSnapshot {
  const exits = exitCount(snapshot.state);
  const exitStep = exits > 0 ? Math.min(snapshot.exitStep + 1, exits - 1) : 0;
  return { state: snapshot.state, turnsInState: snapshot.turnsInState + 1, exitStep };
}

/** Walks at most one transition for this turn. `scope` is the decision scope; `turnsInState` is added here. */
export function advance(snapshot: EngineSnapshot, scope: Scope): EngineSnapshot {
  const facts: Scope = { ...scope, turnsInState: snapshot.turnsInState };
  const hop = HOPS.find(
    (h) => (h.from === "*" || h.from.includes(snapshot.state)) && h.when(facts),
  );
  const next = hop ? enter(hop.to) : stay(snapshot);
  return snapshot.stance === undefined ? next : { ...next, stance: snapshot.stance };
}

/** Raw moves the snapshot's state declares (an aporia state declares the exit at `exitStep`). */
export function movesOf(snapshot: EngineSnapshot): readonly string[] {
  const def = DISCOVERY_POLICY.states[snapshot.state];
  if (!("exits" in def)) return def.moves;
  return def.exits[Math.min(snapshot.exitStep, def.exits.length - 1)]?.moves ?? [];
}

const isPlannerMove = (m: string): m is Move => (PLANNER_MOVES as readonly string[]).includes(m);

/** The planner moves the state admits this turn. */
export function admittedMoves(snapshot: EngineSnapshot): readonly Move[] {
  return movesOf(snapshot).filter(isPlannerMove);
}
