import { nativeCompositionGestures } from "../interaction/native-gestures.js";
import { snapParameter } from "@aporia/core";
import type { SceneControl } from "../interaction/controls.js";
import type { VChild, VNode } from "../vdom/index.js";
import { createSceneInstance, type SceneInstance } from "./instance.js";
import type { RenderOptions } from "./settings.js";
import { controlsOf } from "./visible.js";

/** What moving each control through its range does to the painted figure. */
export interface Sweep {
  /** Every painted text at the initial params. */
  readonly texts: readonly string[];
  /** Text that appears, disappears or sits on a part that changes while a control moves. */
  readonly changing: readonly string[];
  /** Params of the controls that, moved through their whole range, changed nothing painted. */
  readonly dead: readonly string[];
  /** Controls whose range makes the figure fall back to something plainer, with the first value that does. */
  readonly broken: readonly { readonly param: string; readonly at: number }[];
  /** The words the composer gave each control, when it gave any. */
  readonly controls: readonly string[];
  /** Whether the figure has any control at all. */
  readonly interactive: boolean;
  /** Spread (max - min over its own domain) of each curve at the initial params and at every probed stop, by id. */
  readonly spreads: Readonly<Record<string, readonly number[]>>;
}

/** Stops a control is probed at: both ends and the points between. */
const STOPS = 5;

const textOf = (node: VChild): string =>
  typeof node === "string" ? node : node.children.map(textOf).join("");

/** Accessibility text (the figure's title and description): it describes the figure, it is not part of it. */
const HIDDEN: ReadonlySet<string> = new Set(["title", "desc"]);

/** O(subtree) Every text run of a subtree, and the `data-label` of every part in it. */
function labelsOf(node: VChild): string[] {
  if (typeof node === "string") return node.trim() === "" ? [] : [node.trim()];
  if (HIDDEN.has(node.tag)) return [];
  const own = node.attrs["data-label"];
  const here = node.tag === "text" ? [textOf(node).trim()] : [];
  return [
    ...(typeof own === "string" ? [own] : []),
    ...here,
    ...node.children.flatMap(labelsOf),
  ].filter((t) => t !== "");
}

const sameAttrs = (a: VNode, b: VNode): boolean => {
  const keys = new Set([...Object.keys(a.attrs), ...Object.keys(b.attrs)]);
  return [...keys].every((k) => a.attrs[k] === b.attrs[k]);
};

/** The identity a part keeps across repaints, when it has one. */
function keyOf(child: VChild): string | undefined {
  if (typeof child === "string") return undefined;
  const key = [child.attrs["data-key"], child.attrs["data-primitive"], child.attrs["data-id"]]
    .filter((k) => typeof k === "string")
    .join("|");
  return key === "" ? undefined : key;
}

/** O(children) Children of two paints of one parent: matched by identity when they have one, else by order; the rest are alone. */
function pair(
  before: readonly VChild[],
  after: readonly VChild[],
): { both: [VChild, VChild][]; alone: VChild[] } {
  const keyed = new Map<string, VChild>();
  const plain: VChild[] = [];
  for (const c of before) {
    const key = keyOf(c);
    if (key === undefined) plain.push(c);
    else keyed.set(key, c);
  }
  const both: [VChild, VChild][] = [];
  const alone: VChild[] = [];
  let next = 0;
  for (const c of after) {
    const key = keyOf(c);
    const old = key === undefined ? plain[next++] : keyed.get(key);
    if (key !== undefined) keyed.delete(key);
    if (old === undefined) alone.push(c);
    else both.push([old, c]);
  }
  return { both, alone: [...alone, ...keyed.values(), ...plain.slice(next)] };
}

/**
 * O(size of the trees) The labels of what differs between two paints of the same scene: text that changed, and the label
 * of the nearest part around every node whose attributes changed or that appeared or disappeared.
 */
function changedLabels(before: VChild, after: VChild, enclosing: readonly string[]): string[] {
  if (before === after) return [];
  if (typeof before === "string" || typeof after === "string")
    return [...enclosing, ...labelsOf(before), ...labelsOf(after)];
  if (HIDDEN.has(after.tag)) return [];
  const own = after.attrs["data-label"];
  const near = typeof own === "string" ? [own] : enclosing;
  if (before.tag !== after.tag) return [...near, ...labelsOf(before), ...labelsOf(after)];
  const { both, alone } = pair(before.children, after.children);
  const inner = both.flatMap(([was, now]) => changedLabels(was, now, near));
  const entered = alone.length === 0 ? [] : [...near, ...alone.flatMap(labelsOf)];
  const moved = sameAttrs(before, after)
    ? []
    : [...near, ...(after.tag === "text" ? labelsOf(after) : [])];
  return [...moved, ...entered, ...inner];
}

/** O(1) The value on the control's step grid nearest to `value`, within its range. */
function snapped(c: SceneControl, value: number): number {
  return snapParameter(value, c);
}

/** O(1) At most `STOPS` values spread over the control's range, or over its discrete values; a stepped control stops only on its steps. */
export function stopsOf(c: SceneControl): number[] {
  const all =
    c.values.length > 1
      ? [...c.values]
      : Array.from({ length: STOPS }, (_, k) =>
          snapped(c, c.min + ((c.max - c.min) * k) / (STOPS - 1)),
        );
  const picked =
    all.length <= STOPS
      ? all
      : Array.from(
          { length: STOPS },
          (_, k) => all[Math.round((k * (all.length - 1)) / (STOPS - 1))] ?? c.min,
        );
  return [...new Set(picked)];
}

const spreadOf = (scene: SceneInstance, id: string): number | undefined => {
  const d = scene.derived[id];
  const max = d?.["max"];
  const min = d?.["min"];
  return typeof max === "number" && typeof min === "number" ? max - min : undefined;
};

interface Probe {
  readonly labels: string[];
  readonly moved: boolean;
  readonly spreads: [string, number][];
  /** The first value at which the figure could no longer be drawn as drawn at first. */
  readonly broken: number | undefined;
}

const PARAM_REF = /\$([A-Za-z_]\w*)/g;

/**
 * O(external props) What the external engines (3D, sandbox) are handed that a control can move: for each slot, the scope
 * values its props name with `$` (a sandbox reads every param, so its whole scope). The SVG tree only reserves their
 * box, so a control that moves only a 3D object changes this and nothing painted.
 */
export function externalSignature(scene: SceneInstance): string {
  return JSON.stringify(
    scene.externals.map((slot) => {
      const names = externalReads(slot.type, slot.props, slot.scope);
      return [slot.id, slot.props, ...[...new Set(names)].sort().map((n) => slot.scope[n])];
    }),
  );
}

/** A primitive was replaced by its fallback, or the whole figure by a table or text. */
const degraded = (scene: SceneInstance): boolean =>
  scene.degradation.rung !== "none" || scene.degradation.replaced.length > 0;

function curveSpreads(scene: SceneInstance, curves: readonly string[]): [string, number][] {
  return curves.flatMap((id) => {
    const spread = spreadOf(scene, id);
    return spread === undefined ? [] : [[id, spread] as [string, number]];
  });
}

/** O(stops * repaint) Moves one control through its stops on a fresh instance, noting what changes. */
function probe(
  input: unknown,
  options: RenderOptions,
  control: SceneControl,
  curves: readonly string[],
): Probe {
  const scene = createSceneInstance(input, options);
  const labels: string[] = [];
  const spreads: [string, number][] = [];
  let moved = false;
  const sound = !degraded(scene);
  let broken: number | undefined;
  let before = scene.tree;
  let engines = externalSignature(scene);
  for (const value of stopsOf(control)) {
    const ops = scene.setParams({ [control.param]: value });
    if (sound && broken === undefined && degraded(scene)) broken = value;
    const now = externalSignature(scene);
    if (now !== engines) moved ||= broken === undefined;
    engines = now;
    if (ops.length > 0 && broken === undefined) {
      moved = true;
      labels.push(...changedLabels(before, scene.tree, []));
      before = scene.tree;
    }
    spreads.push(...curveSpreads(scene, curves));
  }
  return { labels, moved, spreads, broken };
}

/**
 * O(stops * repaint) Like `probe`, but a control that does nothing under reduced motion is probed again with motion on:
 * some marks (the trails of a flow) exist only then, so the first probe alone would call their control dead.
 */
function probeAlive(
  input: unknown,
  options: RenderOptions,
  control: SceneControl,
  curves: readonly string[],
): Probe {
  const still = probe(input, options, control, curves);
  if (still.moved || still.broken !== undefined || options.reducedMotion === false) return still;
  return probe(input, { ...options, reducedMotion: false }, control, curves);
}

/**
 * O(controls * stops * repaint) Moves every control the reader is given through its range and reports what that changes:
 * the text it touches, the controls that touch nothing, and each curve's spread at every stop. Never throws.
 */
export function sweepFigure(
  input: unknown,
  options: RenderOptions,
  curves: readonly string[],
): Sweep {
  const base = createSceneInstance(input, options);
  const controls = controlsOf(input);
  const probes = controls.map((c) => ({
    param: c.param,
    ...probeAlive(input, options, c, curves),
  }));
  const spreads: Record<string, number[]> = {};
  for (const id of curves) {
    const first = spreadOf(base, id);
    spreads[id] = [
      ...(first === undefined ? [] : [first]),
      ...probes.flatMap((p) => p.spreads.filter(([k]) => k === id).map(([, s]) => s)),
    ];
  }
  return {
    texts: labelsOf(base.tree),
    changing: [...new Set(probes.flatMap((p) => p.labels))],
    dead: probes.filter((p) => !p.moved && p.broken === undefined).map((p) => p.param),
    broken: probes.flatMap((p) =>
      p.broken === undefined ? [] : [{ param: p.param, at: p.broken }],
    ),
    controls: controls.map((c) => c.label).filter((label) => label !== ""),
    interactive: controls.length > 0,
    spreads,
  };
}

function externalReads(
  type: string,
  props: Readonly<Record<string, unknown>>,
  scope: Readonly<Record<string, number>>,
): string[] {
  if (type === "sandbox") return Object.keys(scope);
  const refs = [...JSON.stringify(props).matchAll(PARAM_REF)].map((m) => m[1] ?? "");
  return type === "stage"
    ? [...refs, ...nativeCompositionGestures(props["composition"]).keys()]
    : refs;
}
