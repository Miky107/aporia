import { compile, type CompiledExpression } from "@aporia/core";
import { StageSchema, STAGE_LIMITS, type StageNode, type StageSpec } from "./schema.js";
import type { CompiledStage } from "./types.js";
import { immutable } from "@aporia/scene-runtime/motion";
import { orderBindings } from "./resolve/bindings.js";
import { expandCopies } from "./copies.js";

function references(node: StageNode): string[] {
  return [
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
  const done = new Set<string>(),
    visiting = new Set<string>(),
    result: StageNode[] = [];
  const visit = (node: StageNode, depth: number): void => {
    if (done.has(node.id)) return;
    if (depth > STAGE_LIMITS.depth || visiting.has(node.id))
      throw new Error("cyclic or excessively deep stage dependencies");
    visiting.add(node.id);
    for (const ref of references(node)) {
      const target = byId.get(ref);
      if (!target) throw new Error(`unknown stage reference: ${node.id} -> ${ref}`);
      visit(target, depth + 1);
    }
    visiting.delete(node.id);
    done.add(node.id);
    result.push(node);
  };
  nodes.forEach((n) => {
    visit(n, 0);
  });
  return result;
}
export function compileStage(input: unknown): CompiledStage {
  const spec = immutable(StageSchema.parse(expandCopies(input))),
    order = orderNodes(spec.nodes);
  const views = validateViews(spec);
  for (const node of order) {
    validateNode(node, views);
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
  for (const b of spec.bindings) {
    if (!byId.has(b.target) || Object.values(b.sources).some((s) => !byId.has(s.node)))
      throw new Error("unknown stage binding target");
  }
  const children = new Map<string, StageNode[]>();
  for (const n of order) {
    if (!n.parent) continue;
    const group = children.get(n.parent) ?? [];
    group.push(n);
    children.set(n.parent, group);
  }
  return { spec, order, byId, children, evaluate, bindings: orderBindings(spec) };
}
function validateNode(node: StageNode, views: ReadonlySet<string>): void {
  if (node.viewport && !views.has(node.viewport))
    throw new Error(`unknown stage viewport: ${node.viewport}`);
  if ((node.drag || node.selectable) && !node.label)
    throw new Error(`interactive stage node needs a localized label: ${node.id}`);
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
