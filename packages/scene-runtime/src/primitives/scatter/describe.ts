import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) sentence from the catalog template: the count of well-formed points. */
export function describeScatter(_props: Props, derived: Derived, ctx: RenderCtx): string {
  return message("describe.scatter", { derived }, ctx.locale);
}
