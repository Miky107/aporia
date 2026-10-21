import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { arrowOf } from "./points.js";

/** norm of the components, and the angle from the x axis in radians (atan2, so it is defined for the zero vector). O(1). */
export function deriveVector(props: Props, ctx: RenderCtx): Derived {
  const { components } = arrowOf(props, ctx);
  return {
    norm: Math.hypot(components.x, components.y),
    angle: Math.atan2(components.y, components.x),
  };
}
