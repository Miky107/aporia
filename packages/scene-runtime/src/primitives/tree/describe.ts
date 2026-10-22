import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) sentence from the catalog template: depth and leaf count of the whole tree. */
export function describeTree(_props: Props, derived: Derived, ctx: RenderCtx): string {
  return message("describe.tree", { derived }, ctx.locale);
}
