// Dragging a mark along its param (an interaction `drag` with `capture`, or a point bound to a slider's param): on
// pointer down the mark's position is sampled across the param's range, then the pointer sets the value whose position
// is nearest, between the two closest samples. Arrow keys do the same from the keyboard. The value settles on release.
// A 2D drag samples each of its params on its own (the other held still) and follows the pointer on both at once.
import type { DragAxis, Draggable } from "./targets.js";
import { axesOf, snapped } from "./targets.js";

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface Sample {
  readonly v: number;
  readonly p: Pt;
}

/** Samples taken across the range on pointer down. */
export const SAMPLES = 17;

const dist2 = (a: Pt, b: Pt): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** O(1) The value on the segment a→b nearest the point `pt` (its projection, clamped to the segment). */
function onSegment(a: Sample, b: Sample, pt: Pt): number {
  const dx = b.p.x - a.p.x;
  const dy = b.p.y - a.p.y;
  const len = dx * dx + dy * dy;
  const t =
    len === 0 ? 0 : Math.min(1, Math.max(0, ((pt.x - a.p.x) * dx + (pt.y - a.p.y) * dy) / len));
  return a.v + t * (b.v - a.v);
}

/** O(samples) The value whose sampled position is nearest `pt`, refined between the nearest sample and its neighbours. */
export function nearestValue(samples: readonly Sample[], pt: Pt): number | undefined {
  if (samples.length === 0) return undefined;
  let best = 0;
  samples.forEach((s, k) => {
    if (dist2(s.p, pt) < dist2(samples[best]?.p ?? s.p, pt)) best = k;
  });
  const here = samples[best];
  if (!here) return undefined;
  const sides = [samples[best - 1], samples[best + 1]].filter((s): s is Sample => s !== undefined);
  const refined = sides.map((s) => onSegment(here, s, pt));
  return refined.reduce((v, r) => (Math.abs(r - here.v) > Math.abs(v - here.v) ? r : v), here.v);
}

/** The keyboard's move for a key: one step, or the ends; undefined for keys a drag ignores. O(1). */
export function keyMove(
  d: Omit<DragAxis, "param">,
  key: string,
  value: number,
): number | undefined {
  const step = d.step > 0 ? d.step : (d.max - d.min) / 20;
  const moves: Readonly<Record<string, number>> = {
    ArrowRight: value + step,
    ArrowUp: value + step,
    ArrowLeft: value - step,
    ArrowDown: value - step,
    PageUp: value + step * 5,
    PageDown: value - step * 5,
    Home: d.min,
    End: d.max,
  };
  const next = moves[key];
  return next === undefined ? undefined : snapped(d, next);
}

const VERTICAL = new Set(["ArrowUp", "ArrowDown"]);

/** The param a key moves: up and down move the second param of a 2D drag, every other key the first. O(1). */
export const keyAxis = (d: Draggable, key: string): DragAxis =>
  d.y && VERTICAL.has(key) ? d.y : d;

/** The drag seen as a drag of one of its params, for the words that name its value. O(1). */
const alongAxis = (d: Draggable, a: DragAxis): Draggable =>
  a === d
    ? d
    : { target: d.target, label: a.param, param: a.param, min: a.min, max: a.max, step: a.step };

/** The words for the values a drag sets, one per param. O(1). */
export const sayAll = (d: Draggable, values: readonly number[], h: Pick<DragHost, "say">): string =>
  axesOf(d)
    .map((a, k) => h.say(alongAxis(d, a), values[k] ?? 0))
    .join(" · ");

export interface DragHost {
  readonly host: HTMLElement;
  /** The param's value now. */
  value(param: string): number;
  /** Shows a value while it moves (the figure repaints). */
  input(param: string, value: number): void;
  /** The value the person settled on: one trail step. */
  settle(param: string, value: number): void;
  /** A value to show beside the pointer while dragging; undefined hides it. */
  tip(text: string | undefined, at?: Pt): void;
  /** The words for a value, in the person's number format. */
  say(d: Draggable, value: number): string;
}

const selector = (target: string): string => `[data-id="${target.replace(/"/g, '\\"')}"]`;

/** O(1) The centre of the mark `target` on screen, from its first round body (else its whole group). */
function centreOf(host: HTMLElement, target: string): Pt | undefined {
  const group = host.querySelector(selector(target));
  const body = group?.querySelector("circle, ellipse") ?? group;
  if (!body) return undefined;
  const r = body.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** O(SAMPLES x paint) The mark's position at evenly spaced values of one param; the param is restored after. */
function sample(target: string, a: DragAxis, h: DragHost): Sample[] {
  const now = h.value(a.param);
  const out = Array.from({ length: SAMPLES }, (_, k): Sample[] => {
    const v = a.min + ((a.max - a.min) * k) / (SAMPLES - 1);
    h.input(a.param, v);
    const p = centreOf(h.host, target);
    return p ? [{ v, p }] : [];
  }).flat();
  h.input(a.param, now);
  return out;
}

interface Active {
  readonly d: Draggable;
  /** One sample set per param the drag sets. */
  readonly samples: readonly (readonly Sample[])[];
  values: number[];
}

/** O(params x samples) Moves every param of the active drag to the value nearest the pointer; false if none moved. */
function follow(active: Active, pt: Pt, h: DragHost): boolean {
  const axes = axesOf(active.d);
  const next = axes.map((a, k) => {
    const v = nearestValue(active.samples[k] ?? [], pt);
    return v === undefined ? undefined : snapped(a, v);
  });
  if (next.every((v) => v === undefined)) return false;
  active.values = axes.map((a, k) => {
    const v = next[k] ?? active.values[k] ?? h.value(a.param);
    h.input(a.param, v);
    return v;
  });
  return true;
}

/** Binds pointer and keyboard drags for `drags` on the stage host; returns the unbinding. */
export function bindDrags(drags: readonly Draggable[], h: DragHost): () => void {
  const byTarget = new Map(drags.map((d) => [d.target, d] as const));
  let active: Active | undefined;
  const dragOf = (e: Event): Draggable | undefined => {
    const node = e.target instanceof Element ? e.target.closest("[data-draggable]") : null;
    return node ? byTarget.get(node.getAttribute("data-id") ?? "") : undefined;
  };
  const down = (e: PointerEvent): void => {
    const d = dragOf(e);
    if (!d) return;
    e.preventDefault();
    h.host.setPointerCapture(e.pointerId);
    const axes = axesOf(d);
    active = {
      d,
      samples: axes.map((a) => sample(d.target, a, h)),
      values: axes.map((a) => h.value(a.param)),
    };
  };
  const move = (e: PointerEvent): void => {
    if (!active) return;
    if (!follow(active, { x: e.clientX, y: e.clientY }, h)) return;
    const box = h.host.getBoundingClientRect();
    h.tip(sayAll(active.d, active.values, h), { x: e.clientX - box.left, y: e.clientY - box.top });
  };
  const up = (): void => {
    if (!active) return;
    const { d, values } = active;
    axesOf(d).forEach((a, k) => {
      h.settle(a.param, values[k] ?? h.value(a.param));
    });
    h.tip(undefined);
    active = undefined;
  };
  const key = (e: KeyboardEvent): void => {
    const d = dragOf(e);
    const a = d ? keyAxis(d, e.key) : undefined;
    const v = a ? keyMove(a, e.key, h.value(a.param)) : undefined;
    if (!a || v === undefined) return;
    e.preventDefault();
    h.input(a.param, v);
    h.settle(a.param, v);
  };
  h.host.addEventListener("pointerdown", down);
  h.host.addEventListener("pointermove", move);
  h.host.addEventListener("pointerup", up);
  h.host.addEventListener("pointercancel", up);
  h.host.addEventListener("keydown", key);
  return () => {
    h.host.removeEventListener("pointerdown", down);
    h.host.removeEventListener("pointermove", move);
    h.host.removeEventListener("pointerup", up);
    h.host.removeEventListener("pointercancel", up);
    h.host.removeEventListener("keydown", key);
  };
}

const MARKS = [
  "data-draggable",
  "tabindex",
  "role",
  "aria-valuemin",
  "aria-valuemax",
  "aria-valuenow",
  "aria-valuetext",
] as const;

/**
 * Marks each draggable mark for the pointer, the keyboard and screen readers (a slider with its value), and unmarks the
 * rest. A mark that stays draggable keeps its attributes, so it keeps the keyboard focus. O(drags + marked).
 */
export function markDrags(
  host: HTMLElement,
  drags: readonly Draggable[],
  h: Pick<DragHost, "value" | "say">,
): void {
  const nodes = new Map(
    drags.flatMap((d) => {
      const node = host.querySelector(selector(d.target));
      return node ? [[node, d] as const] : [];
    }),
  );
  for (const n of Array.from(host.querySelectorAll("[data-draggable]"))) {
    if (!nodes.has(n))
      MARKS.forEach((a) => {
        n.removeAttribute(a);
      });
  }
  for (const [node, d] of nodes) {
    const v = h.value(d.param);
    node.setAttribute("data-draggable", "");
    node.setAttribute("tabindex", "0");
    node.setAttribute("role", "slider");
    node.setAttribute("aria-label", d.label);
    node.setAttribute("aria-valuemin", String(d.min));
    node.setAttribute("aria-valuemax", String(d.max));
    node.setAttribute("aria-valuenow", String(v));
    node.setAttribute(
      "aria-valuetext",
      sayAll(
        d,
        axesOf(d).map((a) => h.value(a.param)),
        h,
      ),
    );
  }
}
