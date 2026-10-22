import { makeGraph, type EdgeInput, type Graph, type NodeInput } from "../graph-nodes/graph.js";
import type { Automaton } from "./automaton.js";

/** O(S+T) The automaton as a graph: states are nodes (accepting ones ringed), symbols are edge labels, and the current state is the selection. */
export function automatonGraph(a: Automaton): Graph {
  const nodes = a.states.map((s): NodeInput => ({
    id: s.id,
    label: s.label ?? s.id,
    tone: "ink",
    ring: s.accepting,
  }));
  const edges = a.transitions.map((t): EdgeInput => ({
    from: t.from,
    to: t.to,
    label: t.on,
    directed: true,
    ...(t.tone ? { tone: t.tone } : {}),
    ...(t.dashed ? { dashed: true } : {}),
  }));
  return makeGraph(nodes, edges, a.current);
}
