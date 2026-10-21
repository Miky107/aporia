import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

/** Sentence from the catalog template; an interval-only highlight reads "on the interval". */
export function describeHighlight(props: Props, derived: Derived, ctx: RenderCtx): string {
  const target = asString(props["target"], "the interval");
  return fillDescribe(PRIMITIVES.highlight.a11y.describe, { target, derived }, ctx.lang);
}
