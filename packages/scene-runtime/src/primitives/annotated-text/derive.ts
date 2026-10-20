import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { spansOf, targetOf } from "./spans.js";

/** O(n) `hiddenCount` (hidden spans that exist) and `visible` (ids of the spans drawn). */
export function deriveAnnotatedText(props: Props, ctx: RenderCtx): Derived {
  const spans = spansOf(props, targetOf(props, ctx).text);
  return { hiddenCount: spans.filter((s) => s.hidden).length, visible: spans.filter((s) => !s.hidden).map((s) => s.id) };
}
