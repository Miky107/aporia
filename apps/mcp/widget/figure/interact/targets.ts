// What the person can do directly on a figure, read from its spec: which parts relate to a tapped node
// (its neighbours and its callout), which stage a tap on a node steps to, and which marks can be dragged along a param.
// Defaults make even a minimal spec explorable: a staged graph steps by tapping, a point bound to a ranged param drags.
import type { SceneControl } from "@aporia/scene-runtime";

import { isRecord, listAt, num, recordAt, str, type Rec } from "../../shared/read.js";

/** One param a drag sets, with its range and step. */
export interface DragAxis {
  readonly param: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A mark the person drags to set `param` (and `y.param` when it moves in 2D), within each range and step. */
export interface Draggable extends DragAxis {
  readonly target: string;
  readonly label: string;
  /** The second param of a 2D drag: it follows the pointer's other direction. */
  readonly y?: DragAxis;
}

/** The params a drag sets: the first, then the second of a 2D drag. O(1). */
export const axesOf = (d: Draggable): DragAxis[] => (d.y ? [d, d.y] : [d]);

/** The range and step of `param` across the drags, for drags whose param has no control. O(drags). */
export const dragAxisOf = (drags: readonly Draggable[], param: string): DragAxis | undefined =>
  drags.flatMap(axesOf).find((a) => a.param === param);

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

type Axes = ReadonlyMap<string, DragAxis & { readonly label: string; readonly slider: boolean }>;

/** O(params) The range of every param a drag may set: its control, else the model's ranged param (no step: continuous). */
function axesFrom(spec: unknown, controls: readonly SceneControl[]): Axes {
  const params = Object.entries(recordAt(recordAt(spec, "model"), "params")).flatMap(
    ([param, decl]) => {
      const [min, max] = listAt(decl, "range").map(num);
      if (min === undefined || max === undefined || !(max > min)) return [];
      const step = num(isRecord(decl) ? decl["step"] : undefined) ?? 0;
      return [[param, { param, min, max, step, label: param, slider: false }] as const];
    },
  );
  const fromControls = controls.map(
    (c) =>
      [
        c.param,
        {
          param: c.param,
          min: c.min,
          max: c.max,
          step: c.step,
          label: c.label,
          slider: c.kind === "slider",
        },
      ] as const,
  );
  return new Map([...params, ...fromControls]);
}

const axis = (a: DragAxis): DragAxis => ({ param: a.param, min: a.min, max: a.max, step: a.step });

/** A drag the composer declared: `kind: drag`, `capture` names the mark, `sets` the param, `setsY` a second one. O(1). */
function declared(i: Rec, axes: Axes): Draggable[] {
  const target = str(i["capture"]);
  const x = axes.get(str(i["sets"]) ?? "");
  const setsY = str(i["setsY"]);
  const y = setsY === undefined ? undefined : axes.get(setsY);
  if (i["kind"] !== "drag" || target === undefined || !x || (setsY !== undefined && !y)) return [];
  return [draggable(target, x, { label: str(i["label"]), y })];
}

function draggable(
  target: string,
  x: DragAxis & { readonly label: string },
  more: { readonly label?: string | undefined; readonly y?: DragAxis | undefined } = {},
): Draggable {
  return {
    target,
    ...axis(x),
    label: more.label ?? (x.label !== "" ? x.label : x.param),
    ...(more.y ? { y: axis(more.y) } : {}),
  };
}

/** The slider param one coordinate reads alone, if any. O(text). */
function sliderOf(v: unknown, axes: Axes): (DragAxis & { readonly label: string }) | undefined {
  const names = [...new Set(paramsIn(v))];
  const a = names.length === 1 ? axes.get(names[0] ?? "") : undefined;
  return a?.slider ? a : undefined;
}

/**
 * Marks drawn at a point bound to ranged params: a point whose `at` reads one slider `$param` drags along it; when its
 * `x` and its `y` each read a different one alone, it drags in 2D.
 */
function implied(spec: unknown, axes: Axes): Draggable[] {
  return primitivesOf(spec).flatMap((p) => {
    const id = str(p["id"]);
    if (p["type"] !== "point" || id === undefined) return [];
    const at = recordAt(p, "at");
    const [x, y] = [sliderOf(at["x"], axes), sliderOf(at["y"], axes)];
    if (x && y && x.param !== y.param) return [draggable(id, x, { y })];
    const one = sliderOf(p["at"], axes);
    return one ? [draggable(id, one)] : [];
  });
}

/**
 * Every mark the person can drag: the declared drags (a param past the control cap takes the model's range), then points
 * bound to slider params, one per mark. O(spec).
 */
export function draggablesOf(spec: unknown, controls: readonly SceneControl[]): Draggable[] {
  const axes = axesFrom(spec, controls);
  const all = [
    ...listAt(spec, "interaction")
      .filter(isRecord)
      .flatMap((i) => declared(i, axes)),
    ...implied(spec, axes),
    ...nativeStageDrags(spec, axes),
    ...nativePieceDrags(spec, axes),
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

/** Native stage handles perform the gesture; this registers their authoritative ranges for the host. */
function nativeStageDrags(spec: unknown, axes: Axes): Draggable[] {
  return primitivesOf(spec)
    .filter((p) => p["type"] === "stage")
    .flatMap((p) =>
      listAt(recordAt(p, "composition"), "nodes")
        .filter(isRecord)
        .flatMap((node) => {
          const drag = recordAt(node, "drag"),
            x = axes.get(str(drag["x"]) ?? ""),
            y = axes.get(str(drag["y"]) ?? "");
          const primary = x ?? y;
          if (!primary) return [];
          return [
            draggable(`${String(p["id"])}.${String(node["id"])}`, primary, {
              label: str(node["label"]),
              ...(x && y ? { y } : {}),
            }),
          ];
        }),
    );
}

function nativePieceDrags(spec: unknown, axes: Axes): Draggable[] {
  return primitivesOf(spec)
    .filter((p) => p["type"] === "stage")
    .flatMap((p) =>
      listAt(recordAt(p, "composition"), "nodes")
        .filter(isRecord)
        .flatMap((node) =>
          listAt(node, "manipulate")
            .filter(isRecord)
            .flatMap((binding) => {
              const param = axes.get(str(binding["param"]) ?? "");
              return param
                ? [
                    draggable(
                      `${String(p["id"])}.${String(node["id"])}.${String(binding["object"])}`,
                      param,
                      { label: str(binding["label"]) },
                    ),
                  ]
                : [];
            }),
        ),
    );
}
