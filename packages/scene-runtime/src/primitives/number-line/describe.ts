import { message } from "../../a11y/template.js";
import type { RenderCtx } from "../types.js";
import { requireLine } from "./render.js";

/** O(1) Sentence from the catalog template: the line's range, its label and unit when it has them. */
export function describeNumberLine(_props: unknown, _derived: unknown, ctx: RenderCtx): string {
  const { x } = requireLine(ctx);
  const sentence = message("describe.number-line", { range: x.range }, ctx.locale);
  const caption = [x.label, x.unit].filter((part) => part !== undefined).join(", ");
  return caption === "" ? sentence : `${sentence} (${caption})`;
}
