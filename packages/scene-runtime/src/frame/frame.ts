import {
  asBoolean,
  asPair,
  isRecord,
  oneOf,
  RenderError,
  requirePair,
  type Pair,
  type Props,
} from "../props/read.js";
import { effectiveKind, makeScale, type Scale, type ScaleKind } from "./scale.js";
import { ticksFor } from "./ticks.js";

export interface Axis {
  readonly range: Pair;
  readonly kind: ScaleKind;
  readonly scale: Scale;
  readonly ticks: readonly number[];
  readonly label: string | undefined;
  readonly unit: string | undefined;
}

export interface Plot {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** Model coordinates -> pixels for one scene. Built from its `axes` or `number-line` primitive. */
export interface Frame {
  readonly width: number;
  readonly height: number;
  readonly plot: Plot;
  readonly x: Axis;
  readonly y: Axis;
  readonly grid: boolean;
  readonly px: Scale;
  readonly py: Scale;
  /** A number line: one dimension, y in [-1, 1] is a band around the line and a point without y sits on it. */
  readonly line: boolean;
}

const MARGIN = { left: 48, top: 16, right: 16, bottom: 38 } as const;

function axisProps(props: Props, name: "x" | "y"): Props {
  const value = props[name];
  if (!isRecord(value)) throw new RenderError(`axes.${name} is required`);
  return value;
}

/** A range in order; a zero-width one widens by one unit on each side. */
export function validRange(range: Pair, what: string): Pair {
  const [lo, hi] = range;
  if (lo > hi) throw new RenderError(`${what} range is reversed`);
  return lo === hi ? [lo - 1, hi + 1] : range;
}

/** O(n) Explicit ticks inside the range, in order; undefined when the axis gives none, so the scale picks its own. */
export function explicitTicks(value: unknown, [lo, hi]: Pair): number[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ticks = (value as unknown[]).filter(
    (v): v is number => typeof v === "number" && v >= lo && v <= hi,
  );
  return ticks.length > 0 ? [...new Set(ticks)].sort((a, b) => a - b) : undefined;
}

function buildAxis(props: Props, name: "x" | "y", pixels: Pair): Axis {
  const raw = axisProps(props, name);
  const range = validRange(requirePair(raw["range"], `axes.${name}.range`), `axes.${name}`);
  const kind = effectiveKind(oneOf(raw["scale"], ["linear", "log"], "linear"), range);
  const label = typeof raw["label"] === "string" ? raw["label"] : undefined;
  const unit = typeof raw["unit"] === "string" ? raw["unit"] : undefined;
  return {
    range,
    kind,
    scale: makeScale(kind, range, pixels),
    ticks: explicitTicks(raw["ticks"], range) ?? ticksFor(kind, range),
    label,
    unit,
  };
}

/** With `aspect: equal` the plot shrinks so one model unit is the same length on both axes. */
function equalAspect(plot: Plot, xr: Pair, yr: Pair): Plot {
  const pw = plot.right - plot.left;
  const ph = plot.bottom - plot.top;
  const unit = Math.min(pw / (xr[1] - xr[0]), ph / (yr[1] - yr[0]));
  const w = unit * (xr[1] - xr[0]);
  const h = unit * (yr[1] - yr[0]);
  const left = plot.left + (pw - w) / 2;
  const top = plot.top + (ph - h) / 2;
  return { left, top, right: left + w, bottom: top + h };
}

/** The smallest canvas a frame draws in. */
export function requireRoom(width: number, height: number): void {
  if (width < 120 || height < 90) throw new RenderError("viewport too small for a frame");
}

export function buildFrame(props: Props, width: number, height: number): Frame {
  requireRoom(width, height);
  const base: Plot = {
    left: MARGIN.left,
    top: MARGIN.top,
    right: width - MARGIN.right,
    bottom: height - MARGIN.bottom,
  };
  const xr = validRange(requirePair(axisProps(props, "x")["range"], "axes.x.range"), "axes.x");
  const yr = validRange(requirePair(axisProps(props, "y")["range"], "axes.y.range"), "axes.y");
  const plot = props["aspect"] === "equal" ? equalAspect(base, xr, yr) : base;
  const x = buildAxis(props, "x", [plot.left, plot.right]);
  const y = buildAxis(props, "y", [plot.bottom, plot.top]);
  return {
    width,
    height,
    plot,
    x,
    y,
    grid: asBoolean(props["grid"], false),
    px: x.scale,
    py: y.scale,
    line: false,
  };
}

/** Marks and annotations need the scene frame; a missing frame is a render error. */
export function requireFrame(frame: Frame | undefined, who: string): Frame {
  if (!frame) throw new RenderError(`${who} needs an axes frame`);
  return frame;
}

export const domainOf = (props: Props, frame: Frame): Pair =>
  asPair(props["domain"]) ?? frame.x.range;
