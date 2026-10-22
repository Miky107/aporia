import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

/** O(1) Text rung: the author's fallback sentence, else the caption, else the catalog's "not available" line. */
export function toTextFrame(props: Props, ctx: RenderCtx): Props {
  const sentence = asString(props["fallback"], "");
  const text = sentence === "" ? asString(props["caption"], "") : sentence;
  return { text: text === "" ? templateOf(ctx.locale, "figure.unavailable") : text };
}
