import { EDGE_KINDS, NODE_KINDS, PLANNER_BOUNDS, type EdgeKind, type NodeKind, type PlannerBound } from "@aporia/core/generated";

// Kind registry over the generated contract (graph/kinds.yaml): the single place the domain asks "is this kind valid".
export type { EdgeKind, NodeKind, PlannerBound };
export { PLANNER_BOUNDS };

export function isNodeKind(value: string): value is NodeKind {
  return Object.hasOwn(NODE_KINDS, value);
}

export function isEdgeKind(value: string): value is EdgeKind {
  return Object.hasOwn(EDGE_KINDS, value);
}

export function edgeAcceptsKinds(kind: EdgeKind, from: NodeKind, to: NodeKind): boolean {
  const def = EDGE_KINDS[kind];
  return def.from.includes(from) && def.to.includes(to);
}

// Upper bound of rows one planner excerpt may read: sum of the generated bounds (R-10 section 3.7).
export const EXCERPT_ROW_BUDGET: number = Object.values(PLANNER_BOUNDS).reduce((sum, bound) => sum + bound, 0);
