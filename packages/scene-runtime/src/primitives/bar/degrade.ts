import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import { listOf } from "../shared/list-source.js";
import { recordsOf } from "../shared/records.js";
import type { RenderCtx } from "../types.js";

const LABELS: Readonly<Record<Lang, { category: string; value: string }>> = {
  en: { category: "Category", value: "Value" },
  es: { category: "Categoría", value: "Valor" },
};

/** O(n) rung `table`: one row per bar. Lenient on purpose: a bad value stays visible as given rather than failing the fallback. */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const xKey = asString(props["x"], "x");
  const yKey = asString(props["y"], "y");
  const labels = LABELS[ctx.lang];
  const rows = recordsOf(listOf(props, "data", ctx)).map((record) => ({
    label: asString(record[xKey], ""),
    value: record[yKey] ?? "",
  }));
  return {
    type: "table",
    id: asString(props["id"], "bar"),
    columns: [
      { key: "label", label: labels.category },
      { key: "value", label: labels.value },
    ],
    rows,
  };
}
