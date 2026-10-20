import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

const MAX_CHARS = 4000;

/** O(1) text of a frame: its `text` prop, else `model.data.text` (a `source` reference), cut to 4000 chars. */
export function textOf(props: Props, ctx: Pick<RenderCtx, "data">): string {
  const own = props["text"];
  const text = typeof own === "string" ? own : asString(ctx.data["text"], "");
  return text.slice(0, MAX_CHARS);
}
