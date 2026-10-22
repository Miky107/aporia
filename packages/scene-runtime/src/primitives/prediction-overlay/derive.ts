import type { Fn, Sample } from "../../model/index.js";
import { isFiniteNumber, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolveValue } from "../shared/value.js";
import { polylineOf } from "./polyline.js";

const BARE_ID = /^[a-z][a-z0-9_-]*$/;
const RELATIVE_TOLERANCE = 0.01;
/** Share of the y axis a drawn shape may stray from the curve (root mean square) and still match it. */
const SHAPE_TOLERANCE = 0.1;
const NOTHING: Derived = { differs: 0, delta: 0, truth: Number.NaN };

/** O(primitives) Whether `compareTo` names a curve of the scene: a drawn shape is then compared with its function. */
export const comparesToCurve = (
  compareTo: unknown,
  ctx: Pick<RenderCtx, "primitives">,
): compareTo is string =>
  typeof compareTo === "string" &&
  ctx.primitives.some((p) => p["type"] === "curve" && p["id"] === compareTo);

/** `compareTo` is a derived ref (`r.value`) or a primitive id, whose `value` is used. */
function truthOf(compareTo: unknown, ctx: RenderCtx): number | undefined {
  if (typeof compareTo !== "string") return undefined;
  return resolveValue(BARE_ID.test(compareTo) ? `${compareTo}.value` : compareTo, ctx);
}

/** O(points) Root-mean-square vertical gap between the drawn points and the curve where it is defined. */
function rmsGap(line: readonly Sample[], fn: Fn): number | undefined {
  const gaps = line.map((p) => p.y - fn(p.x)).filter(Number.isFinite);
  if (gaps.length === 0) return undefined;
  return Math.sqrt(gaps.reduce((sum, g) => sum + g * g, 0) / gaps.length);
}

/**
 * O(points) A drawn `polyline` against a curve: `delta` is the root-mean-square vertical gap, and the drawing differs
 * when that gap passes a tenth of the y axis. Without a drawing (it is still to come), nothing differs.
 */
function versusCurve(props: Props, curveId: string, ctx: RenderCtx): Derived {
  const gap = rmsGap(polylineOf(props["polyline"]), ctx.fnOf(curveId));
  if (gap === undefined) return NOTHING;
  const [lo, hi] = ctx.frame?.y.range ?? [0, 1];
  return {
    differs: gap > SHAPE_TOLERANCE * Math.abs(hi - lo) ? 1 : 0,
    delta: gap,
    truth: Number.NaN,
  };
}

/**
 * differs (1/0) and signed delta of the prediction against the truth; `truth` is also exposed. A curve as `compareTo`
 * is a shape to follow, not a number. Without a numeric prediction or a reference, nothing differs.
 */
export function derivePrediction(props: Props, ctx: RenderCtx): Derived {
  const compareTo = props["compareTo"];
  if (comparesToCurve(compareTo, ctx)) return versusCurve(props, compareTo, ctx);
  const truth = truthOf(compareTo, ctx);
  const predicted = props["value"];
  if (truth === undefined || !isFiniteNumber(predicted))
    return { ...NOTHING, truth: truth ?? Number.NaN };
  const delta = predicted - truth;
  return {
    differs: Math.abs(delta) > Math.max(1e-6, RELATIVE_TOLERANCE * Math.abs(truth)) ? 1 : 0,
    delta,
    truth,
  };
}
