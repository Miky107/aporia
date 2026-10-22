import { message } from "../../a11y/template.js";
import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { eventsOf, formatAt, scaleOf } from "./events.js";

/** O(n) sentence from the catalog template. */
export function describeTimeline(props: Props, _derived: Derived, ctx: RenderCtx): string {
  const { events, isDate } = eventsOf(props, ctx);
  const scale = scaleOf(props, events, isDate);
  return message(
    "describe.timeline",
    {
      events,
      range: [formatAt(scale.lo, scale.isDate), formatAt(scale.hi, scale.isDate)],
      selected: asString(props["selected"], templateOf(ctx.locale, "word.none")),
    },
    ctx.locale,
  );
}
