// What the person can do directly on a figure, read from its spec (docs/UX.md §3): which parts relate to a tapped node
// (its neighbours and its callout), which stage a tap on a node steps to, and which marks can be dragged along a param.
// Defaults make even a minimal spec explorable: a staged graph steps by tapping, a point bound to a ranged param drags.
import type { SceneControl } from "@aporia/scene-runtime";

import { isRecord, listAt, str, type Rec } from "../../shared/read.js";

/** A mark the person drags to set `param`, within the control's range and step. */
export interface Draggable {
  readonly target: string;
  readonly param: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly label: string;
}

const primitivesOf = (spec: unknown): Rec[] => listAt(spec, "primitives").filter(isRecord);
const PARAM = /\$([A-Za-z_]\w*)/g;

/** The `$param` names a value mentions. O(text). */
const paramsIn = (v: unknown): string[] =>
  [...JSON.stringify(v ?? null).matchAll(PARAM)].map((m) => m[1] ?? "");

/** The primitive `id` of the spec. O(primitives). */
const primitiveOf = (spec: unknown, id: string): Rec | undefined =>
  primitivesOf(spec).find((p) => p["id"] === id);

/** The node a `node:<id>` key names, or undefined for any other key. O(1). */
export const nodeOfKey = (key: string): string | undefined =>
  key.startsWith("node:") ? key.slice("node:".length) : undefined;

/** The nodes joined to `node` by an edge of the graph primitive `graph`, either way. O(edges). */
export function neighboursOf(spec: unknown, graph: string, node: string): string[] {
  const edges = listAt(primitiveOf(spec, graph), "edges").filter(isRecord);
  const near = edges.flatMap((e) => {
    if (e["from"] === node) return [str(e["to"])];
    if (e["to"] === node) return [str(e["from"])];
    return [];
  });
  return [...new Set(near.filter((n): n is string => n !== undefined && n !== node))];
}

/** The param and value a tap on a staged node sets: the graph's bound `step` param, to the node's stage. O(nodes). */
export function stepOfTap(
  spec: unknown,
  graph: string,
  node: string,
): { readonly param: string; readonly value: number } | undefined {
  const props = primitiveOf(spec, graph);
  const step = str(props?.["step"]);
  const param = step?.startsWith("$") ? step.slice(1) : undefined;
  const stage = listAt(props, "nodes")
    .filter(isRecord)
    .find((n) => n["id"] === node)?.["stage"];
  return param !== undefined && typeof stage === "number" ? { param, value: stage } : undefined;
}

/** A drag the composer declared: `kind: drag`, `capture` names the mark, `sets` the param. O(1). */
function declared(i: Rec, controls: ReadonlyMap<string, SceneControl>): Draggable[] {
  const target = str(i["capture"]);
  const param = str(i["sets"]);
  const control = param === undefined ? undefined : controls.get(param);
  if (i["kind"] !== "drag" || target === undefined || !control) return [];
  return [draggable(target, control, str(i["label"]))];
}

const draggable = (target: string, c: SceneControl, label?: string): Draggable => ({
  target,
  param: c.param,
  min: c.min,
  max: c.max,
  step: c.step,
  label: label ?? (c.label !== "" ? c.label : c.param),
});

/** Marks drawn at a point bound to exactly one ranged param: a point whose `at` reads one `$param` the figure controls. */
function implied(spec: unknown, controls: ReadonlyMap<string, SceneControl>): Draggable[] {
  return primitivesOf(spec).flatMap((p) => {
    const id = str(p["id"]);
    const names = [...new Set(paramsIn(p["at"]))];
    const control = names.length === 1 ? controls.get(names[0] ?? "") : undefined;
    return p["type"] === "point" && id !== undefined && control?.kind === "slider"
      ? [draggable(id, control)]
      : [];
  });
}

/** Every mark the person can drag: the declared drags, then points bound to a slider's param, one per mark. O(spec). */
export function draggablesOf(spec: unknown, controls: readonly SceneControl[]): Draggable[] {
  const byParam = new Map(controls.map((c) => [c.param, c] as const));
  const all = [
    ...listAt(spec, "interaction")
      .filter(isRecord)
      .flatMap((i) => declared(i, byParam)),
    ...implied(spec, byParam),
  ];
  return all.filter((d, k) => all.findIndex((o) => o.target === d.target) === k);
}

/** The value nearest `v` on the control's grid, inside its range. O(1). */
export function snapped(d: Pick<Draggable, "min" | "max" | "step">, v: number): number {
  const clamped = Math.min(d.max, Math.max(d.min, v));
  if (!(d.step > 0)) return clamped;
  const k = Math.round((clamped - d.min) / d.step);
  return Math.min(d.max, Number((d.min + k * d.step).toFixed(6)));
}
