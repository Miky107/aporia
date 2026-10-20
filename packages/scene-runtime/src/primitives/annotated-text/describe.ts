import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { spansOf, targetOf } from "./spans.js";

/** O(n) sentence from the catalog template. */
export function describeAnnotatedText(props: Props, derived: Derived, ctx: RenderCtx): string {
  const spans = spansOf(props, targetOf(props, ctx).text);
  return fillDescribe(PRIMITIVES["annotated-text"].a11y.describe, { spans, derived }, ctx.lang);
}
