import type { VNode } from "@aporia/scene-runtime/vdom";
import type { Bounds, Matrix2 } from "../types.js";
import { bounds, corners, multiply, IDENTITY } from "../geometry/affine.js";
import { svgMatrix } from "../geometry/svg-matrix.js";
import { svgShapeBounds, type SvgViewport } from "./svg-shapes.js";
import { svgViewport, useFrame } from "./svg-viewport.js";

export interface MathGeometry {
  readonly partBounds: Readonly<Record<string, Bounds>>;
  readonly partSpaces: Readonly<Record<string, Matrix2>>;
  readonly partAncestors: Readonly<Record<string, readonly string[]>>;
  readonly ink: readonly { readonly bounds: Bounds; readonly parts: readonly string[] }[];
}
interface Walk {
  readonly matrix: Matrix2;
  readonly ancestors: readonly string[];
  readonly capture: boolean;
  readonly definitions: boolean;
  readonly viewport: SvgViewport;
  readonly insertion?: Matrix2;
}
class Geometry {
  readonly partBounds: Record<string, Bounds> = {};
  readonly partSpaces: Record<string, Matrix2> = {};
  readonly partAncestors: Record<string, readonly string[]> = {};
  readonly ink: { bounds: Bounds; parts: readonly string[] }[] = [];
  constructor(private readonly ids: ReadonlyMap<string, VNode>) {}
  visit(node: VNode, state: Walk): Bounds | undefined {
    const next = childState(node, state),
      name = partName(node),
      boxes = this.own(node, next),
      children = node.children.filter((c): c is VNode => typeof c === "object");
    if (state.capture)
      for (const box of boxes) this.ink.push({ bounds: box, parts: next.ancestors });
    const nested = children
      .map((c) => this.visit(c, next))
      .filter((b): b is Bounds => b !== undefined);
    boxes.push(...nested);
    const box = boxes.length ? bounds(boxes.flatMap(corners)) : undefined;
    if (name && state.capture) {
      this.partSpaces[name] = next.insertion ?? next.matrix;
      this.partAncestors[name] = state.ancestors;
      if (box && !next.definitions) this.partBounds[name] = box;
    }
    return next.definitions ? undefined : box;
  }
  private own(node: VNode, state: Walk): Bounds[] {
    if (state.definitions) return [];
    const own = svgShapeBounds(node, state.matrix, state.viewport);
    const reused = node.tag === "use" ? this.reuse(node, state) : undefined;
    return [own, reused].filter((b): b is Bounds => b !== undefined);
  }
  private reuse(node: VNode, state: Walk): Bounds | undefined {
    const ref = String(node.attrs["href"] ?? node.attrs["xlink:href"] ?? "").slice(1),
      source = this.ids.get(ref);
    if (!source) return undefined;
    const reused = useFrame(node, source, state.viewport);
    return this.visit(reused.node, {
      matrix: multiply(state.matrix, reused.frame.matrix),
      viewport: reused.frame.viewport,
      ancestors: [],
      capture: false,
      definitions: false,
    });
  }
}
/** Measure geometric ink, excluding definitions until a use actually instantiates them. */
export function mathGeometry(
  tree: VNode,
  unit = 0.001,
  outer: Matrix2 = IDENTITY,
  size?: SvgViewport,
): MathGeometry {
  const view = String(
    tree.attrs["viewBox"] ?? `0 0 ${String(tree.attrs["width"])} ${String(tree.attrs["height"])}`,
  )
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  const viewport = size ?? { width: Number(view[2]) * unit, height: Number(view[3]) * unit },
    sized = {
      ...tree,
      attrs: { ...tree.attrs, width: viewport.width, height: viewport.height, x: 0, y: 0 },
    },
    result = new Geometry(indexTree(sized));
  result.visit(sized, {
    matrix: outer,
    ancestors: [],
    capture: true,
    definitions: false,
    viewport,
  });
  return {
    partBounds: result.partBounds,
    partSpaces: result.partSpaces,
    partAncestors: result.partAncestors,
    ink: result.ink,
  };
}
function childState(node: VNode, state: Walk): Walk {
  const frame = node.tag === "svg" ? svgViewport(node, state.viewport) : undefined,
    m = multiply(state.matrix, svgMatrix(String(node.attrs["transform"] ?? ""))),
    name = partName(node);
  return {
    ...state,
    matrix: frame ? multiply(m, frame.matrix) : m,
    insertion: m,
    viewport: frame?.viewport ?? state.viewport,
    definitions: state.definitions || ["defs", "symbol", "clipPath", "mask"].includes(node.tag),
    ancestors: name ? [...state.ancestors, name] : state.ancestors,
  };
}
function partName(node: VNode): string | undefined {
  const name = node.attrs["data-math-part"];
  return typeof name === "string" ? name : undefined;
}
function indexTree(tree: VNode, result = new Map<string, VNode>()): ReadonlyMap<string, VNode> {
  if (tree.attrs["id"]) result.set(String(tree.attrs["id"]), tree);
  tree.children.forEach((c) => {
    if (typeof c === "object") indexTree(c, result);
  });
  return result;
}
