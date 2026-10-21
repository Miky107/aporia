import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { kindOf } from "./geometry.js";

/** The catalog template: the kind of the shape and its derived area. */
export function describeShape(props: Props, derived: Derived, ctx: RenderCtx): string {
  return fillDescribe(PRIMITIVES.shape.a11y.describe, { kind: kindOf(props), derived }, ctx.lang);
}
