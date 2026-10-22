import { asPair, isFiniteNumber, isRecord, type Pair, type Props } from "../../props/read.js";
import { listOf } from "../shared/list-source.js";
import { rowToneOf } from "../shared/row-tone.js";
import type { Tone } from "../shared/tones.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

/** One point of the cloud, with what an object row adds to a bare `[x, y]` pair. */
export interface Dot {
  readonly x: number;
  readonly y: number;
  readonly label?: string;
  readonly info?: string;
  readonly tone?: Tone;
  /** The source row (empty for a pair), read by `where`. */
  readonly row: Props;
}

const DOT_TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** O(|expr|) A coordinate as a number, an expression or a derived ref; NaN when it does not resolve, so the point is skipped. */
function coordinate(value: unknown, ctx: RenderCtx | undefined): number {
  if (isFiniteNumber(value)) return value;
  if (ctx === undefined || typeof value !== "string") return Number.NaN;
  try {
    return resolveValue(value, ctx);
  } catch {
    return Number.NaN;
  }
}

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

/** O(1) An object row as a dot, or undefined when its coordinates do not resolve. */
function rowDot(row: Props, ctx: RenderCtx | undefined): Dot | undefined {
  const x = coordinate(row["x"], ctx);
  const y = coordinate(row["y"], ctx);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  const tone = rowToneOf(row, DOT_TONES, ctx);
  const label = text(row["label"]);
  const info = text(row["info"]);
  return {
    x,
    y,
    row,
    ...(label === undefined ? {} : { label }),
    ...(info === undefined ? {} : { info }),
    ...(tone === undefined ? {} : { tone }),
  };
}

/** O(1) A pair or an object row as a dot; anything malformed is undefined. */
function dotOf(entry: unknown, ctx: RenderCtx | undefined): Dot | undefined {
  const pair = asPair(entry);
  if (pair !== undefined) return { x: pair[0], y: pair[1], row: {} };
  return isRecord(entry) ? rowDot(entry, ctx) : undefined;
}

/** O(n) The entries of `props.points`: inline, or a `model.data` key when ctx is given. */
function entriesOf(props: Props, ctx: RenderCtx | undefined): readonly unknown[] {
  if (Array.isArray(props["points"])) return props["points"] as unknown[];
  return ctx === undefined || typeof props["points"] !== "string"
    ? []
    : listOf(props, "points", ctx);
}

/** O(n) The well-formed points of `props.points` (pairs or rows). A malformed entry is skipped, so it neither draws nor counts. */
export function dotsOf(props: Props, ctx?: RenderCtx): Dot[] {
  return entriesOf(props, ctx).flatMap((entry) => {
    const dot = dotOf(entry, ctx);
    return dot === undefined ? [] : [dot];
  });
}

/** O(n) The well-formed `[x, y]` pairs of `props.points`. */
export const pairsOf = (props: Props, ctx?: RenderCtx): Pair[] =>
  dotsOf(props, ctx).map((d) => [d.x, d.y] as const);

/**
 * O(n) Least-squares slope of y on x over the pairs. Undefined when the x values do not spread (fewer than two distinct
 * values), because a vertical cloud has no slope.
 */
export function slopeOf(pairs: readonly Pair[]): number | undefined {
  if (new Set(pairs.map(([x]) => x)).size < 2) return undefined;
  const meanX = mean(pairs.map(([x]) => x));
  const meanY = mean(pairs.map(([, y]) => y));
  let sxy = 0;
  let sxx = 0;
  for (const [x, y] of pairs) {
    sxy += (x - meanX) * (y - meanY);
    sxx += (x - meanX) ** 2;
  }
  return sxy / sxx;
}
