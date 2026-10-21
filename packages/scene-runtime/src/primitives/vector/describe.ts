import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";

/** Sentence from the catalog template: label, magnitude and angle (radians). */
export function describeVector(props: Props, derived: Derived, ctx: RenderCtx): string {
  const label = asString(props["label"], String(props["id"]));
  return fillDescribe(PRIMITIVES.vector.a11y.describe, { label, derived }, ctx.lang);
}
