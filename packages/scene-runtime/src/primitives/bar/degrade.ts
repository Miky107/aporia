import { templateOf } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { listOf } from "../shared/list-source.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

/** O(n) rung `table`: one row per bar. Lenient on purpose: a bad value stays visible as given rather than failing the fallback. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const xKey = asString(props["x"], "x");
  const yKey = asString(props["y"], "y");
  const rows = recordsOf(listOf(props, "data", ctx)).map((record) => ({
    label: asString(record[xKey], ""),
    value: record[yKey] ?? "",
  }));
  return {
    type: "table",
    id: asString(props["id"], "bar"),
    columns: [
      { key: "label", label: templateOf(ctx.locale, "column.category") },
      { key: "value", label: templateOf(ctx.locale, "column.value") },
    ],
    rows,
  };
}
