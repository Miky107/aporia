import { requireFrame } from "../../frame/index.js";
import type { Fn } from "../../model/index.js";
import { asPair, asString, oneOf, RenderError, requireNumber, type Pair, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

export const METHODS = ["exact", "left", "right", "mid", "trapezoid"] as const;
export type Method = (typeof METHODS)[number];

const MAX_RECTANGLES = 1024;
const SIMPSON_INTERVALS = 400;
export const OFFSETS: Readonly<Record<"left" | "right" | "mid", number>> = { left: 0, right: 1, mid: 0.5 };

/** Resolved inputs of an `area`: the height function (upper minus lower), interval, method and count. */
export interface AreaSpec {
  readonly upper: Fn;
  readonly lower: Fn;
  readonly interval: Pair;
  readonly method: Method;
  readonly n: number;
}

export function areaSpec(props: Props, ctx: RenderCtx): AreaSpec {
  const frame = requireFrame(ctx.frame, "area");
  const method = oneOf(props["method"], METHODS, "exact");
  const above = asString(props["above"], "");
  const n = method === "exact" ? 0 : Math.trunc(requireNumber(props["n"], "area.n"));
  if (method !== "exact" && (n < 1 || n > MAX_RECTANGLES)) throw new RenderError(`area.n must be in 1..${String(MAX_RECTANGLES)}`);
  return {
    upper: ctx.fnOf(asString(props["under"], "")),
    lower: above === "" ? () => 0 : ctx.fnOf(above),
    interval: asPair(props["interval"]) ?? frame.x.range,
    method,
    n,
  };
}

const height = (spec: AreaSpec, x: number): number => spec.upper(x) - spec.lower(x);

function simpson(spec: AreaSpec): number {
  const [a, b] = spec.interval;
  const dx = (b - a) / SIMPSON_INTERVALS;
  const weights = Array.from({ length: SIMPSON_INTERVALS + 1 }, (_, i) =>
    i === 0 || i === SIMPSON_INTERVALS ? 1 : i % 2 === 1 ? 4 : 2,
  );
  return (dx / 3) * weights.reduce((sum, w, i) => sum + w * height(spec, a + i * dx), 0);
}

function riemann(spec: AreaSpec, offset: number): number {
  const [a, b] = spec.interval;
  const dx = (b - a) / spec.n;
  return dx * Array.from({ length: spec.n }, (_, i) => height(spec, a + (i + offset) * dx)).reduce((s, v) => s + v, 0);
}

function trapezoid(spec: AreaSpec): number {
  const [a, b] = spec.interval;
  const dx = (b - a) / spec.n;
  const ends = Array.from({ length: spec.n }, (_, i) => height(spec, a + i * dx) + height(spec, a + (i + 1) * dx));
  return (dx / 2) * ends.reduce((s, v) => s + v, 0);
}

/** The area by the declared method (`exact` is a composite Simpson rule). */
export function areaValue(spec: AreaSpec): number {
  if (spec.method === "trapezoid") return trapezoid(spec);
  return spec.method === "exact" ? simpson(spec) : riemann(spec, OFFSETS[spec.method]);
}

export const exactArea = (spec: AreaSpec): number => simpson(spec);
