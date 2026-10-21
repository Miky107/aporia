import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { fieldOf } from "./options.js";

/** O(1) sentence from the catalog template: the particle count, the field name and whether the particles move. */
export function describeParticleFlow(props: Props, derived: Derived, ctx: RenderCtx): string {
  const scope = { derived, field: fieldOf(props), motion: ctx.reducedMotion ? "static" : "moving" };
  return fillDescribe(PRIMITIVES["particle-flow"].a11y.describe, scope, ctx.lang);
}
