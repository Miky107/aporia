import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { eventsOf, formatAt, gapsOf } from "./events.js";

const LABELS: Readonly<Record<Lang, { at: string; label: string; gap: string; days: string }>> = {
  en: { at: "Date", label: "Event", gap: "Since the previous", days: "days" },
  es: { at: "Fecha", label: "Evento", gap: "Desde el anterior", days: "días" },
};

/** O(n log n) rung `table`: events in chronological order with their gap. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const { events, isDate } = eventsOf(props, ctx);
  const gaps = gapsOf(events, isDate);
  const labels = LABELS[ctx.lang];
  const rows = events
    .map((e, i) => ({ at: e.at, row: { id: e.id, at: formatAt(e.at, isDate), label: e.label, gap: gaps[i] ?? 0 } }))
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.row);
  return {
    type: "table",
    id: asString(props["id"], "timeline"),
    columns: [
      { key: "at", label: labels.at },
      { key: "label", label: labels.label },
      { key: "gap", label: labels.gap, unit: isDate ? labels.days : "" },
    ],
    rows,
  };
}
