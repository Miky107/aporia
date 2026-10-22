import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { eventsOf, formatAt, gapsOf } from "./events.js";

/** O(n log n) rung `table`: events in chronological order with their gap. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const { events, isDate } = eventsOf(props, ctx);
  const gaps = gapsOf(events, isDate);
  const rows = events
    .map((e, i) => ({
      at: e.at,
      row: { id: e.id, at: formatAt(e.at, isDate), label: e.label, gap: gaps[i] ?? 0 },
    }))
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.row);
  return {
    type: "table",
    id: asString(props["id"], "timeline"),
    columns: [
      { key: "at", label: templateOf(ctx.locale, "column.date") },
      { key: "label", label: templateOf(ctx.locale, "column.event") },
      {
        key: "gap",
        label: templateOf(ctx.locale, "column.sincePrevious"),
        unit: isDate ? templateOf(ctx.locale, "unit.days") : "",
      },
    ],
    rows,
  };
}
