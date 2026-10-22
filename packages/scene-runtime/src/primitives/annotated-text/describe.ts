import { message } from "../../a11y/template.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { spansOf, targetOf } from "./spans.js";

/** O(n) sentence from the catalog template. */
export function describeAnnotatedText(props: Props, derived: Derived, ctx: RenderCtx): string {
  const spans = spansOf(props, targetOf(props, ctx).text);
  return message("describe.annotated-text", { spans, derived }, ctx.locale);
}
