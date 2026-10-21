import type { Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { arrowOf } from "./points.js";

/** Rung `segment`: the arrow as a segment from origin to tip, both resolved to numbers so the segment needs no expressions. O(1). */
export function toSegment(props: Props, ctx: RenderCtx): Props {
  const { origin, tip } = arrowOf(props, ctx);
  return {
    on: props["on"],
    from: { x: origin.x, y: origin.y },
    to: { x: tip.x, y: tip.y },
    tone: props["tone"],
  };
}
