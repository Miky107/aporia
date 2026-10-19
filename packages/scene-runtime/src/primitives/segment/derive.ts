import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { resolvePoint } from "../shared/value.js";

/** slope (NaN for a vertical segment) and euclidean length. */
export function deriveSegment(props: Props, ctx: RenderCtx): Derived {
  const from = resolvePoint(props["from"], ctx);
  const to = resolvePoint(props["to"], ctx);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return { slope: dx === 0 ? Number.NaN : dy / dx, length: Math.hypot(dx, dy) };
}
