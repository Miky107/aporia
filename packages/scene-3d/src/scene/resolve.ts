import type { Space3dProps } from "@aporia/core/generated";
import type { Scope } from "../api.js";
import { evalNum, evalVec3, type EvalCtx, type V3 } from "../expr/evaluate.js";
import { resolveGeometry } from "./geometry-fields.js";
import { childrenOf, objectsOf, type PathedObject, type Space3dObject } from "./spec.js";
import type { OwnNode, ResolvedLook, ResolvedNode, ResolvedTransform } from "./types.js";

const ORIGIN: V3 = [0, 0, 0];
const UNIT: V3 = [1, 1, 1];

/** `scale` is a uniform number or `[x, y, z]`. */
function resolveScale(raw: Space3dObject["scale"], ctx: EvalCtx, path: string): V3 {
  if (Array.isArray(raw)) return evalVec3(raw, UNIT, ctx, path);
  const k = evalNum(raw, 1, ctx, path);
  return [k, k, k];
}

/** O(1) Position, rotation, scale and pivot (the pivot defaults to the position). */
export function resolveTransform(o: Space3dObject, ctx: EvalCtx, path: string): ResolvedTransform {
  const position = evalVec3(o.position, ORIGIN, ctx, `${path}.position`);
  return {
    position,
    rotation: evalVec3(o.rotation, ORIGIN, ctx, `${path}.rotation`),
    scale: resolveScale(o.scale, ctx, `${path}.scale`),
    pivot: evalVec3(o.pivot, position, ctx, `${path}.pivot`),
  };
}

/** O(1) Visibility (zero hides) and opacity clamped to [0, 1]. */
export function resolveLook(o: Space3dObject, ctx: EvalCtx, path: string): ResolvedLook {
  const visible =
    typeof o.visible === "boolean"
      ? o.visible
      : evalNum(o.visible, 1, ctx, `${path}.visible`) !== 0;
  const opacity = Math.max(0, Math.min(1, evalNum(o.opacity, 1, ctx, `${path}.opacity`)));
  return { material: o.material, visible, opacity };
}

/** One object, not its children: transform, look and geometry, all numeric. `pickable` comes from the frame. */
export function resolveOwn(
  o: Space3dObject,
  ctx: EvalCtx,
  path: string,
  pickable: boolean,
): OwnNode {
  return {
    id: o.id,
    path,
    shape: o.shape,
    label: o.label,
    pick: pickable && o.pick !== false,
    transform: resolveTransform(o, ctx, path),
    look: resolveLook(o, ctx, path),
    geometry: resolveGeometry(o, ctx, path),
  };
}

/** Path of the `index`-th child of a node. */
export const childPath = (path: string, index: number): string =>
  `${path}.children[${String(index)}]`;

/** O(subtree) The whole subtree under one object. */
export function resolveNode(
  o: Space3dObject,
  ctx: EvalCtx,
  path: string,
  pickable: boolean,
): ResolvedNode {
  return resolveTree({ o, ctx, path, pickable });
}
function resolveTree(input: {
  o: Space3dObject;
  ctx: EvalCtx;
  path: string;
  pickable: boolean;
  visit?: ((node: OwnNode) => void) | undefined;
}): ResolvedNode {
  const own = resolveOwn(input.o, input.ctx, input.path, input.pickable);
  input.visit?.(own);
  const children = childrenOf(input.o).map((o, i) =>
    resolveTree({ ...input, o, pickable: own.pick, path: childPath(input.path, i) }),
  );
  return { ...own, children };
}

/** O(objects + samples) Every top-level object of a frame under one scope. Pure. */
export function resolveSpec(
  props: Space3dProps,
  scope: Scope,
  visit?: (node: OwnNode) => void,
): ResolvedNode[] {
  const ctx: EvalCtx = { scope };
  return objectsOf(props).map((o, i) =>
    resolveTree({ o, ctx, path: `objects[${String(i)}]`, pickable: props.pick === true, visit }),
  );
}

/** Depth-first list of a forest. */
export function flatten(nodes: readonly ResolvedNode[]): ResolvedNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

function walk(
  objects: readonly Space3dObject[],
  pathOf: (index: number) => string,
): PathedObject[] {
  return objects.flatMap((object, i) => {
    const path = pathOf(i);
    return [{ object, path }, ...walk(childrenOf(object), (j) => childPath(path, j))];
  });
}

/** O(objects) Every object of a frame, depth first, with its spec path (group children included). */
export const walkObjects = (props: Space3dProps): PathedObject[] =>
  walk(objectsOf(props), (i) => `objects[${String(i)}]`);
