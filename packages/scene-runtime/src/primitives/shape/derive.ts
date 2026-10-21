import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { areaOf } from "./geometry.js";

/** O(n) `area`: pi r^2 for a circle, the shoelace area of the vertices for a polygon (0 below three). */
export function deriveShape(props: Props, ctx: RenderCtx): Derived {
  return { area: areaOf(props, ctx) };
}
