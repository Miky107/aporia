import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

/** O(1) sentence from the catalog template: the lattice size. */
export function describeGrid(props: Props, _derived: Derived, ctx: RenderCtx): string {
  return message("describe.grid", { rows: props["rows"], cols: props["cols"] }, ctx.locale);
}
