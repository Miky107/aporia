import type { LayoutSpec } from "../spec-extensions.js";
import { LayoutError, type Box } from "./types.js";

export const GUTTER = 16;
export const MIN_SIZE = 80;

type Constraint = NonNullable<LayoutSpec["constraints"]>[number];
type Arrange = NonNullable<LayoutSpec["arrange"]>;
type Mutable = { x: number; y: number; width: number; height: number };

const VERTICAL = new Set<Constraint["rel"]>(["below", "above"]);
const HORIZONTAL = new Set<Constraint["rel"]>(["rightOf", "leftOf"]);

function fit(value: number, size: number, extent: number): number {
  return Math.min(Math.max(Math.round(value), 0), Math.max(0, extent - size));
}

function clampBox(b: Mutable, width: number, height: number): Box {
  const w = Math.min(Math.max(Math.round(b.width), MIN_SIZE), Math.max(1, Math.floor(width)));
  const h = Math.min(Math.max(Math.round(b.height), MIN_SIZE), Math.max(1, Math.floor(height)));
  return { x: fit(b.x, w, width), y: fit(b.y, h, height), width: w, height: h };
}

/** Arrangement of the regions: a directional constraint between two of them wins over `arrange`; `single` shares the canvas. */
function effectiveArrange(layout: LayoutSpec, ids: readonly string[], constraints: readonly Constraint[]): { arrange: Arrange; gutter: number } {
  const pair = constraints.filter((c) => ids.includes(c.a) && ids.includes(c.b) && c.a !== c.b);
  const v = pair.find((c) => VERTICAL.has(c.rel));
  const h = pair.find((c) => HORIZONTAL.has(c.rel));
  if (v) return { arrange: "column", gutter: v.gap ?? GUTTER };
  if (h) return { arrange: "row", gutter: h.gap ?? GUTTER };
  return { arrange: layout.arrange ?? "row", gutter: GUTTER };
}

function baseBoxes(count: number, plan: { arrange: Arrange; gutter: number }, w: number, h: number): Mutable[] {
  const { arrange, gutter } = plan;
  if (count === 1 || arrange === "single") return Array.from({ length: count }, () => ({ x: 0, y: 0, width: w, height: h }));
  if (arrange === "row") {
    const bw = (w - gutter) / 2;
    return [0, 1].map((i) => ({ x: i * (bw + gutter), y: 0, width: bw, height: h }));
  }
  const bh = (h - gutter) / 2;
  return [0, 1].map((i) => ({ x: 0, y: i * (bh + gutter), width: w, height: bh }));
}

/** Puts the dependent region of a directional constraint after its anchor so the base split already satisfies it. */
function sortByDirection(ids: string[], cs: readonly Constraint[]): string[] {
  const [first, second] = ids;
  const swap = cs.some((c) => (c.a === first && (c.rel === "below" || c.rel === "rightOf")) || (c.a === second && (c.rel === "above" || c.rel === "leftOf")));
  return swap && first !== undefined && second !== undefined ? [second, first] : ids;
}

function target(c: Constraint, a: Mutable, b: Mutable): { axis: "x" | "y"; value: number } {
  const gap = c.gap ?? GUTTER;
  switch (c.rel) {
    case "below": return { axis: "y", value: b.y + b.height + gap };
    case "above": return { axis: "y", value: b.y - a.height - gap };
    case "rightOf": return { axis: "x", value: b.x + b.width + gap };
    case "leftOf": return { axis: "x", value: b.x - a.width - gap };
    case "alignX": return { axis: "x", value: b.x };
    case "alignY": return { axis: "y", value: b.y };
  }
}

/** Kahn topological order over dependency edges b -> a. O(V + E); throws on a cycle. */
function topoOrder(ids: readonly string[], cs: readonly Constraint[]): string[] {
  const indeg = new Map(ids.map((i) => [i, 0]));
  const out = new Map<string, string[]>(ids.map((i) => [i, []]));
  for (const c of cs) {
    indeg.set(c.a, (indeg.get(c.a) ?? 0) + 1);
    out.get(c.b)?.push(c.a);
  }
  const queue = ids.filter((i) => indeg.get(i) === 0);
  for (let head = 0; head < queue.length; head++) {
    for (const next of out.get(queue[head] as string) ?? []) {
      const d = (indeg.get(next) ?? 0) - 1;
      indeg.set(next, d);
      if (d === 0) queue.push(next);
    }
  }
  if (queue.length !== ids.length) throw new LayoutError("layout constraints are cyclic");
  return queue;
}

function applyConstraints(ids: readonly string[], boxes: Map<string, Mutable>, cs: readonly Constraint[]): void {
  const byA = new Map<string, Constraint[]>();
  for (const c of cs) byA.set(c.a, [...(byA.get(c.a) ?? []), c]);
  for (const id of topoOrder(ids, cs)) {
    const set: Partial<Record<"x" | "y", number>> = {};
    for (const c of byA.get(id) ?? []) {
      const a = boxes.get(c.a) as Mutable;
      const t = target(c, a, boxes.get(c.b) as Mutable);
      const value = Math.round(t.value);
      if (set[t.axis] !== undefined && set[t.axis] !== value) throw new LayoutError(`Restricciones incompatibles sobre ${id}`);
      set[t.axis] = value;
      a[t.axis] = value;
    }
  }
}

function usable(constraints: readonly Constraint[], ids: readonly string[]): Constraint[] {
  const known = new Set(ids);
  const cs = constraints.filter((c) => known.has(c.a) && known.has(c.b));
  if (cs.some((c) => c.a === c.b)) throw new LayoutError("a layout constraint cannot refer to itself");
  return cs;
}

/**
 * Boxes per region id inside [0,width]x[0,height], integer, at least 80x80 (or the bounds if smaller).
 * Regions and constraints are the contract's (`regions[].id`, `constraints[].a|b` name regions). O(V + E) with V <= 2
 * regions and E <= 12 constraints; throws LayoutError on cycles or conflicts. Empty without a layout.
 */
export function computeRegions(layout: LayoutSpec | undefined, width: number, height: number): ReadonlyMap<string, Box> {
  const result = new Map<string, Box>();
  const regions = layout?.regions ?? [];
  if (!layout || regions.length === 0) return result;
  const constraints = layout.constraints ?? [];
  const ids = sortByDirection(regions.map((r) => r.id).slice(0, 2), constraints);
  const plan = effectiveArrange(layout, ids, constraints);
  const base = baseBoxes(ids.length, plan, width, height);
  const raw = new Map(ids.map((id, i) => [id, base[i] as Mutable]));
  applyConstraints(ids, raw, usable(constraints, ids));
  for (const [id, b] of raw) result.set(id, clampBox(b, width, height));
  return result;
}

/** SVG transform that moves a region's content to its box origin. O(1). */
export function regionTransform(box: Box): string {
  return `translate(${String(box.x)},${String(box.y)})`;
}
