import type { Sample } from "../../model/index.js";
import { isRecord, RenderError, type Props } from "../../props/read.js";
import { resolvePoint } from "../shared/value.js";
import type { RenderCtx } from "../types.js";

export interface Arrow {
  readonly origin: Sample;
  readonly components: Sample;
  /** origin + components: where the arrowhead sits. */
  readonly tip: Sample;
}

const isFinitePoint = (p: Sample): boolean => Number.isFinite(p.x) && Number.isFinite(p.y);

/** Origin, components and tip of a vector in model units; throws when a point is malformed or not finite. O(1). */
export function arrowOf(props: Props, ctx: RenderCtx): Arrow {
  if (!isRecord(props["origin"])) throw new RenderError("vector.origin must be {x, y}");
  if (!isRecord(props["components"])) throw new RenderError("vector.components must be {x, y}");
  const origin = resolvePoint(props["origin"], ctx);
  const components = resolvePoint(props["components"], ctx);
  const tip = { x: origin.x + components.x, y: origin.y + components.y };
  if (!isFinitePoint(origin) || !isFinitePoint(components) || !isFinitePoint(tip)) {
    throw new RenderError("vector origin and components must be finite");
  }
  return { origin, components, tip };
}
