import type { Props } from "../../props/read.js";
import { RenderError } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { areaSpec, areaValue, exactArea } from "./compute.js";

/** value by the declared method, and its difference from the exact area. */
export function deriveArea(props: Props, ctx: RenderCtx): Derived {
  const spec = areaSpec(props, ctx);
  const value = areaValue(spec);
  const exact = exactArea(spec);
  if (!Number.isFinite(value) || !Number.isFinite(exact)) throw new RenderError("area is not finite on its interval");
  return { value, error: value - exact };
}
