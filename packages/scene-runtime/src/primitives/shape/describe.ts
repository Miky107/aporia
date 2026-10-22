import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { kindOf } from "./geometry.js";

/** The catalog template: the kind of the shape and its derived area. */
export function describeShape(props: Props, derived: Derived, ctx: RenderCtx): string {
  return message("describe.shape", { kind: kindOf(props), derived }, ctx.locale);
}
