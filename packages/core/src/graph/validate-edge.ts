import {
  EDGE_KINDS,
  type EdgeKind,
  type EdgeKindDef,
  type NodeKind,
} from "../../generated/graph.js";

export interface EdgeCandidate {
  readonly kind: EdgeKind;
  readonly fromId: string;
  readonly toId?: string | null | undefined;
  readonly toKnId?: string | null | undefined;
}

export interface EdgeContext {
  /** Node kinds of the two endpoints, resolved by the caller from the store. */
  readonly from: NodeKind;
  readonly to: NodeKind;
  /** Existing edges of the same kind; needed only for acyclic kinds. */
  readonly sameKindEdges?: readonly {
    readonly fromId: string;
    readonly toId?: string | null | undefined;
  }[];
  readonly defs?: Readonly<Record<EdgeKind, EdgeKindDef>>;
}

export interface EdgeViolation {
  readonly rule: "edge-endpoints" | "edge-target" | "edge-acyclic";
  readonly message: string;
}

const target = (e: EdgeCandidate): string | undefined => e.toKnId ?? e.toId ?? undefined;

const targetProblems = (e: EdgeCandidate, def: EdgeKindDef): EdgeViolation[] => {
  const both = Boolean(e.toId) && Boolean(e.toKnId);
  const none = !e.toId && !e.toKnId;
  if (both || none)
    return [{ rule: "edge-target", message: "exactly one of toId or toKnId is required" }];
  const cross = def.layer === "cross";
  if (cross && !e.toKnId)
    return [{ rule: "edge-target", message: `${e.kind} is a cross edge and needs toKnId` }];
  if (!cross && e.toKnId)
    return [{ rule: "edge-target", message: `${e.kind} stays in one layer and needs toId` }];
  return [];
};

const endpointProblems = (
  e: EdgeCandidate,
  ctx: EdgeContext,
  def: EdgeKindDef,
): EdgeViolation[] => [
  ...(def.from.includes(ctx.from)
    ? []
    : [
        {
          rule: "edge-endpoints" as const,
          message: `${e.kind} cannot start at a ${ctx.from} (allowed: ${def.from.join(", ")})`,
        },
      ]),
  ...(def.to.includes(ctx.to)
    ? []
    : [
        {
          rule: "edge-endpoints" as const,
          message: `${e.kind} cannot end at a ${ctx.to} (allowed: ${def.to.join(", ")})`,
        },
      ]),
];

/** True when `to` already reaches `from` through the given edges, so adding from->to would close a cycle. */
function closesCycle(
  from: string,
  to: string,
  edges: NonNullable<EdgeContext["sameKindEdges"]>,
): boolean {
  const next = new Map<string, string[]>();
  for (const { fromId, toId } of edges)
    if (toId) next.set(fromId, [...(next.get(fromId) ?? []), toId]);
  const seen = new Set<string>();
  const stack = [to];
  while (stack.length > 0) {
    const node = stack.pop() as string;
    if (node === from) return true;
    if (!seen.has(node)) {
      seen.add(node);
      stack.push(...(next.get(node) ?? []));
    }
  }
  return false;
}

const cycleProblems = (e: EdgeCandidate, ctx: EdgeContext, def: EdgeKindDef): EdgeViolation[] => {
  const to = target(e);
  if (!def.acyclic || to === undefined) return [];
  return closesCycle(e.fromId, to, ctx.sameKindEdges ?? [])
    ? [{ rule: "edge-acyclic", message: `${e.kind} would create a cycle` }]
    : [];
};

/** Checks a candidate edge against graph/kinds.yaml: endpoint kinds, single target, layer and acyclicity. Pure. */
export function validateEdge(edge: EdgeCandidate, ctx: EdgeContext): EdgeViolation[] {
  const def = (ctx.defs ?? EDGE_KINDS)[edge.kind];
  return [
    ...targetProblems(edge, def),
    ...endpointProblems(edge, ctx, def),
    ...cycleProblems(edge, ctx, def),
  ];
}
