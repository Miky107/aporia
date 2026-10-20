import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { layoutCards } from "./render.js";
import { selectCitations } from "./select.js";

/** O(C + K) Number of citations selected and how many do not fit the region (listed by the table rung instead). */
export function deriveCitationStrip(props: Props, ctx: RenderCtx): Derived {
  const chosen = selectCitations(props, ctx);
  const layout = layoutCards(chosen.length, ctx.width, ctx.height);
  return { count: chosen.length, hidden: Math.max(chosen.length - layout.visible, 0) };
}
