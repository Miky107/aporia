import { validateSpatialPanels, validateSpatialFrame } from "./spatial/pose-contract.js";
import { validateManipulation } from "./spatial/validate.js";
import { Space3dPropsSchema } from "@aporia/core/generated";
import { compile, type CompiledExpression } from "@aporia/core";
import { StageSchema, STAGE_LIMITS, type StageNode, type StageSpec } from "./schema.js";
import type { CompiledStage } from "./types.js";
import { immutable } from "@aporia/scene-runtime/motion";
import { orderBindings } from "./resolve/bindings.js";
import { expandCopies } from "./copies.js";
import { referenceNode } from "./part-refs.js";

function references(node: StageNode): string[] {
  return [
    node.project?.space,
    node.parent,
    node.coordinates,
    node.copyOf,
    node.from?.target,
    node.to?.target,
    node.clip,
    node.mask,
    node.place?.target,
    node.source,
  ].filter((id): id is string => id !== undefined);
}
/** Topological reference ordering also rejects indirect parent/anchor dependency cycles. */
function orderNodes(nodes: readonly StageNode[]): StageNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (byId.size !== nodes.length) throw new Error("duplicate stage node id");
  const depths = new Map<string, number>(),
    visiting = new Set<string>(),
    result: StageNode[] = [];
  const visit = (node: StageNode): number => {
    const known = depths.get(node.id);
    if (known !== undefined) return known;
    if (visiting.has(node.id) || visiting.size > STAGE_LIMITS.depth)
      throw new Error("cyclic or excessively deep stage dependencies");
    visiting.add(node.id);
    const depth = Math.max(
      0,
      ...references(node).map((ref) => 1 + visit(referenceNode(ref, byId))),
    );
    if (depth > STAGE_LIMITS.depth)
      throw new Error("cyclic or excessively deep stage dependencies");
    visiting.delete(node.id);
    depths.set(node.id, depth);
    result.push(node);
    return depth;
  };
  nodes.forEach((n) => {
    visit(n);
  });
  return result;
}
export function compileStage(input: unknown): CompiledStage {
  const spec = immutable(StageSchema.parse(expandCopies(input))),
    order = orderNodes(spec.nodes);
  const views = validateViews(spec);
  validateSpatialPanels(order);
  if (order.filter((n) => n.kind === "space3d" && !n.definition).length > STAGE_LIMITS.spatialViews)
    throw new Error("stage exceeds spatial view budget");
  for (const node of order) {
    validateNode(node, views);
    validateManipulation(node);
    if (node.kind === "space3d") Space3dPropsSchema.parse(node.scene);
  }
  const cache = new Map<string, CompiledExpression>();
  const evaluate = (
    source: string,
    params: Readonly<Record<string, number>>,
    locals: Readonly<Record<string, number>> = {},
  ): number => {
    let expr = cache.get(source);
    if (!expr) {
      const parsed = compile(source);
      if (!parsed.ok) throw new Error(`stage expression: ${parsed.error.message}`);
      expr = parsed.value;
      cache.set(source, expr);
    }
    return expr.run({ params, vars: { ...params, ...locals } });
  };
  const byId = new Map(order.map((n) => [n.id, n]));
  if (spec.clock && byId.get(spec.clock)?.kind !== "tracker")
    throw new Error("stage clock must name a tracker");
  for (const b of spec.bindings) {
    if (!byId.has(b.target) || Object.values(b.sources).some((s) => !byId.has(s.node)))
      throw new Error("unknown stage binding target");
  }
  validateFitting(spec, byId);
  const children = childrenOf(order);
  const stage = { spec, order, byId, children, evaluate, bindings: orderBindings(spec) };
  validateSpatialFrame(stage);
  return stage;
}
function validateNode(node: StageNode, views: ReadonlySet<string>): void {
  if (node.viewport && !views.has(node.viewport))
    throw new Error(`unknown stage viewport: ${node.viewport}`);
  if ((node.drag || node.selectable) && !node.label)
    throw new Error(`interactive stage node needs a localized label: ${node.id}`);
  validateStructure(node);
  if (node.drag) validateDrag(node);
  if (node.values) validateMatrix(node.values);
  if (node.domain[0] >= node.domain[1] || node.range[0] >= node.range[1])
    throw new Error("stage coordinate ranges must increase");
}
function validateMatrix(values: readonly (readonly unknown[])[]): void {
  const width = values[0]?.length ?? 0;
  if (values.some((row) => row.length !== width))
    throw new Error("matrix rows must have matching lengths");
}

function validateViews(spec: StageSpec): ReadonlySet<string> {
  const ids = spec.viewports?.map((v) => v.id) ?? ["main"],
    views = new Set(ids);
  if (views.size !== ids.length) throw new Error("duplicate stage viewport id");
  return views;
}

function validateDrag(node: StageNode): void {
  for (const axis of ["x", "y"] as const) {
    const name = node.drag?.[axis];
    if (name && node[axis] !== name && node[axis] !== `$${name}`)
      throw new Error(
        `drag ${axis} must directly reference its parameter; use a parent transform for scaling`,
      );
  }
  if (node.drag && node.drag.min > node.drag.max) throw new Error("invalid drag range");
}

function childrenOf(order: readonly StageNode[]): Map<string, StageNode[]> {
  const children = new Map<string, StageNode[]>();
  for (const n of order) {
    const parent = n.parent ?? n.coordinates;
    if (!parent) continue;
    const group = children.get(parent) ?? [];
    group.push(n);
    children.set(parent, group);
  }
  return children;
}

function validateStructure(node: StageNode): void {
  if (node.parent && node.coordinates) throw new Error("use either parent or coordinates");
  if (node.project && (node.parent || node.coordinates))
    throw new Error("projected marks use screen coordinates");
}

function validateFitting(spec: StageSpec, byId: ReadonlyMap<string, StageNode>): void {
  for (const view of spec.viewports ?? []) {
    if (view.fit && view.mode !== "2d") throw new Error("viewport fit requires a 2D view");
    for (const ref of view.fit?.objects ?? []) referenceNode(ref, byId);
  }
}
