import { isFiniteNumber, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolveValue } from "../shared/value.js";

const BARE_ID = /^[a-z][a-z0-9_-]*$/;
const RELATIVE_TOLERANCE = 0.01;

/** `compareTo` is a derived ref (`r.value`) or a primitive id, whose `value` is used. */
function truthOf(compareTo: unknown, ctx: RenderCtx): number | undefined {
  if (typeof compareTo !== "string") return undefined;
  return resolveValue(BARE_ID.test(compareTo) ? `${compareTo}.value` : compareTo, ctx);
}

/**
 * differs (1/0) and signed delta of the prediction against the truth; `truth` is also exposed.
 * Without a numeric prediction or a reference, nothing differs.
 */
export function derivePrediction(props: Props, ctx: RenderCtx): Derived {
  const truth = truthOf(props["compareTo"], ctx);
  const predicted = props["value"];
  if (truth === undefined || !isFiniteNumber(predicted)) return { differs: 0, delta: 0, truth: truth ?? Number.NaN };
  const delta = predicted - truth;
  return { differs: Math.abs(delta) > Math.max(1e-6, RELATIVE_TOLERANCE * Math.abs(truth)) ? 1 : 0, delta, truth };
}
