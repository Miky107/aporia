import { messagesOf } from "../../i18n/messages.js";
import type { Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { selectCitations } from "./select.js";

/** O(C + K) TODO(R-11 §7): `citation-strip` is not in contracts/ yet, so its sentence is local to the runtime. */
export function describeCitationStrip(props: Props, _derived: Derived, ctx: RenderCtx): string {
  const words = messagesOf(ctx.lang);
  const chosen = selectCitations(props, ctx);
  if (chosen.length === 0) return words.citedNone;
  return words.citedSources(chosen.length, chosen.map((c) => c.id).join(", "));
}
