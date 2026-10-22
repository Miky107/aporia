import type { LayoutSpec } from "../spec-extensions.js";
import { contentWeights, NARROW_SLICE, type Natural } from "./content.js";
import { LayoutError, type Box } from "./types.js";

export const GUTTER = 16;
export const MIN_SIZE = 80;
/** Linked views a layout may arrange: a table per stage of a pipeline, a view per scale. */
export const MAX_REGIONS = 4;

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
function effectiveArrange(
  layout: LayoutSpec,
  ids: readonly string[],
  constraints: readonly Constraint[],
): { arrange: Arrange; gutter: number } {
  const pair = constraints.filter((c) => ids.includes(c.a) && ids.includes(c.b) && c.a !== c.b);
  const v = pair.find((c) => VERTICAL.has(c.rel));
  const h = pair.find((c) => HORIZONTAL.has(c.rel));
  if (v) return { arrange: "column", gutter: v.gap ?? GUTTER };
  if (h) return { arrange: "row", gutter: h.gap ?? GUTTER };
  return { arrange: layout.arrange ?? "row", gutter: GUTTER };
}

type RegionSpec = NonNullable<LayoutSpec["regions"]>[number];

/** A slice of the arrangement: one region, or the regions of a group that split it across. */
interface Slot {
  readonly ids: readonly string[];
  readonly weights: readonly number[];
}

const weightOf = (r: RegionSpec | undefined): number =>
  r?.weight !== undefined && r.weight > 0 ? r.weight : 1;

/** O(V) The slots of the arrangement in region order: a group takes the slot of its first region and the largest weight. */
function slotsOf(ids: readonly string[], regions: readonly RegionSpec[]): Slot[] {
  const byId = new Map(regions.map((r) => [r.id, r] as const));
  const slots: { ids: string[]; weights: number[]; group?: string }[] = [];
  for (const id of ids) {
    const r = byId.get(id);
    const shared = r?.group === undefined ? undefined : slots.find((s) => s.group === r.group);
    if (shared) {
      shared.ids.push(id);
      shared.weights.push(weightOf(r));
    } else
      slots.push({ ids: [id], weights: [weightOf(r)], ...(r?.group ? { group: r.group } : {}) });
  }
  return slots;
}

/** O(n) Lengths of `total` minus the gutters, split in proportion to `weights`. */
function split(total: number, weights: readonly number[], gutter: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const free = total - gutter * (weights.length - 1);
  return weights.map((w) => (free * w) / sum);
}

/** O(n) Boxes along one axis of `box`: in a row side by side, else stacked, each as long as its share. */
function along(box: Mutable, row: boolean, weights: readonly number[], gutter: number): Mutable[] {
  let at = row ? box.x : box.y;
  return split(row ? box.width : box.height, weights, gutter).map((len) => {
    const b = row ? { ...box, x: at, width: len } : { ...box, y: at, height: len };
    at += len + gutter;
    return b;
  });
}

/**
 * O(V) Weights of stacked slices from the height their content needs, when no region has an authored weight and the
 * caller can measure; undefined keeps the authored (or equal) split.
 */
function stackedWeights(
  slots: readonly Slot[],
  regions: readonly RegionSpec[],
  plan: Plan,
  size: Size,
): number[] | undefined {
  if (!plan.natural || regions.some((r) => r.weight !== undefined)) return undefined;
  const measured = slots.map((s) => ({
    ids: s.ids,
    widths: split(size.w, s.weights, plan.gutter),
  }));
  return contentWeights(
    measured,
    plan.natural,
    size.h - plan.gutter * (slots.length - 1),
    MIN_SIZE,
  );
}

/**
 * O(V) Whether a row is too narrow for what it holds: its slices are under NARROW_SLICE and some region's content needs
 * more height than the row has, so stacking the regions shows it; false when the caller cannot measure.
 */
function overflowsRow(slots: readonly Slot[], natural: Natural | undefined, size: Size): boolean {
  if (!natural) return false;
  const slice = (size.w - GUTTER * (slots.length - 1)) / slots.length;
  if (slice >= NARROW_SLICE) return false;
  return slots.some((s) => s.ids.some((id) => (natural(id, slice) ?? 0) > size.h));
}

interface Plan {
  readonly arrange: Arrange;
  readonly gutter: number;
  readonly natural?: Natural | undefined;
}
type Size = { readonly w: number; readonly h: number };

/**
 * O(V) Slices of the canvas along the arrangement's axis, in proportion to their weights and `gutter` apart; the regions
 * of a group split their slice the other way. `single` shares the canvas.
 */
function baseBoxes(
  ids: readonly string[],
  regions: readonly RegionSpec[],
  plan: Plan,
  size: Size,
): Map<string, Mutable> {
  const canvas = { x: 0, y: 0, width: size.w, height: size.h };
  if (ids.length === 1 || plan.arrange === "single")
    return new Map(ids.map((id) => [id, { ...canvas }]));
  const row = plan.arrange === "row";
  const slots = slotsOf(ids, regions);
  const authored = slots.map((s) => Math.max(...s.weights));
  const weights = row ? authored : (stackedWeights(slots, regions, plan, size) ?? authored);
  const outer = along(canvas, row, weights, plan.gutter);
  const boxes = new Map<string, Mutable>();
  slots.forEach((slot, i) => {
    const inner = along(outer[i] ?? canvas, !row, slot.weights, plan.gutter);
    slot.ids.forEach((id, k) => boxes.set(id, inner[k] ?? canvas));
  });
  return boxes;
}

/** The pair a directional constraint orders: [region that comes first, region that comes after], undefined for an alignment. */
function order(c: Constraint): readonly [string, string] | undefined {
  if (c.rel === "below" || c.rel === "rightOf") return [c.b, c.a];
  if (c.rel === "above" || c.rel === "leftOf") return [c.a, c.b];
  return undefined;
}

/**
 * Puts every dependent region after its anchor so the base split already satisfies the directional constraints; ties keep
 * the declared order. O(V^2 * E); a cycle keeps the declared order and `applyConstraints` reports it.
 */
function sortByDirection(ids: readonly string[], cs: readonly Constraint[]): string[] {
  const edges = cs.flatMap((c) => {
    const pair = order(c);
    return pair !== undefined &&
      pair[0] !== pair[1] &&
      ids.includes(pair[0]) &&
      ids.includes(pair[1])
      ? [pair]
      : [];
  });
  const placed: string[] = [];
  const waiting = [...ids];
  while (waiting.length > 0) {
    const ready = waiting.findIndex((id) =>
      edges.every(([first, after]) => after !== id || placed.includes(first)),
    );
    if (ready < 0) return [...ids];
    placed.push(...waiting.splice(ready, 1));
  }
  return placed;
}

function target(c: Constraint, a: Mutable, b: Mutable): { axis: "x" | "y"; value: number } {
  const gap = c.gap ?? GUTTER;
  switch (c.rel) {
    case "below":
      return { axis: "y", value: b.y + b.height + gap };
    case "above":
      return { axis: "y", value: b.y - a.height - gap };
    case "rightOf":
      return { axis: "x", value: b.x + b.width + gap };
    case "leftOf":
      return { axis: "x", value: b.x - a.width - gap };
    case "alignX":
      return { axis: "x", value: b.x };
    case "alignY":
      return { axis: "y", value: b.y };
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

function applyConstraints(
  ids: readonly string[],
  boxes: Map<string, Mutable>,
  cs: readonly Constraint[],
): void {
  const byA = new Map<string, Constraint[]>();
  for (const c of cs) byA.set(c.a, [...(byA.get(c.a) ?? []), c]);
  for (const id of topoOrder(ids, cs)) {
    const set: Partial<Record<"x" | "y", number>> = {};
    for (const c of byA.get(id) ?? []) {
      const a = boxes.get(c.a) as Mutable;
      const t = target(c, a, boxes.get(c.b) as Mutable);
      const value = Math.round(t.value);
      if (set[t.axis] !== undefined && set[t.axis] !== value)
        throw new LayoutError(`Restricciones incompatibles sobre ${id}`);
      set[t.axis] = value;
      a[t.axis] = value;
    }
  }
}

function usable(constraints: readonly Constraint[], ids: readonly string[]): Constraint[] {
  const known = new Set(ids);
  const cs = constraints.filter((c) => known.has(c.a) && known.has(c.b));
  if (cs.some((c) => c.a === c.b))
    throw new LayoutError("a layout constraint cannot refer to itself");
  return cs;
}

/**
 * Boxes per region id inside [0,width]x[0,height], integer, at least 80x80 (or the bounds if smaller).
 * Regions and constraints are the contract's (`regions[].id`, `constraints[].a|b` name regions). A row or column splits
 * the canvas into one slice per region (or group), sized by weight; a row too narrow for its slices stacks, and stacked
 * slices without authored weights take the height `natural` says their content needs. O(V^2 * E + E) with V <= MAX_REGIONS regions and E <= 12 constraints;
 * throws LayoutError on cycles or conflicts. Empty without a layout.
 */
export function computeRegions(
  layout: LayoutSpec | undefined,
  width: number,
  height: number,
  natural?: Natural,
): ReadonlyMap<string, Box> {
  const result = new Map<string, Box>();
  const regions = layout?.regions ?? [];
  if (!layout || regions.length === 0) return result;
  const constraints = layout.constraints ?? [];
  const ids = sortByDirection(regions.map((r) => r.id).slice(0, MAX_REGIONS), constraints);
  const arranged = effectiveArrange(layout, ids, constraints);
  const narrow =
    arranged.arrange === "row" &&
    !constraints.some((c) => HORIZONTAL.has(c.rel)) &&
    overflowsRow(slotsOf(ids, regions), natural, { w: width, h: height });
  const plan = { ...arranged, arrange: narrow ? "column" : arranged.arrange, natural } as const;
  const raw = baseBoxes(ids, regions, plan, { w: width, h: height });
  applyConstraints(ids, raw, usable(constraints, ids));
  for (const [id, b] of raw) result.set(id, clampBox(b, width, height));
  return result;
}

/** SVG transform that moves a region's content to its box origin. O(1). */
export function regionTransform(box: Box): string {
  return `translate(${String(box.x)},${String(box.y)})`;
}
