import { fillDescribe } from "../../a11y/template.js";
import { PRIMITIVES } from "../../catalog/index.js";
import { messagesOf } from "../../i18n/messages.js";
import { asString, type Props } from "../../props/read.js";
import type { Derived, RenderCtx } from "../types.js";
import { eventsOf, formatAt, scaleOf } from "./events.js";

/** O(n) sentence from the catalog template. */
export function describeTimeline(props: Props, _derived: Derived, ctx: RenderCtx): string {
  const { events, isDate } = eventsOf(props, ctx);
  const scale = scaleOf(props, events, isDate);
  return fillDescribe(
    PRIMITIVES.timeline.a11y.describe,
    {
      events,
      range: [formatAt(scale.lo, scale.isDate), formatAt(scale.hi, scale.isDate)],
      selected: asString(props["selected"], messagesOf(ctx.lang).none),
    },
    ctx.lang,
  );
}
