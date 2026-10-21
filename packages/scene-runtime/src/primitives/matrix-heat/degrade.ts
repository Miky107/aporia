import type { Lang } from "../../i18n/lang.js";
import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

const LABELS: Readonly<Record<Lang, { row: string }>> = {
  en: { row: "Row" },
  es: { row: "Fila" },
};

/** Rows that are arrays; anything else reads as an empty row, so a bad value stays visible rather than failing the fallback. */
function rowsLenient(raw: unknown): unknown[][] {
  if (!Array.isArray(raw)) return [];
  return (raw as unknown[]).map((row) => (Array.isArray(row) ? (row as unknown[]) : []));
}

/** O(cells) Rung `table`: one row per matrix row, one column per matrix column (the table caps the columns at 8). */
export function tableFallback(props: Props, ctx: RenderCtx): Props {
  const matrix = rowsLenient(props["values"]);
  const cols = Math.max(0, ...matrix.map((row) => row.length));
  const columns = [
    { key: "row", label: LABELS[ctx.lang].row },
    ...Array.from({ length: cols }, (_, j) => ({ key: `c${String(j)}`, label: String(j + 1) })),
  ];
  const rows = matrix.map((row, i) => ({
    row: i + 1,
    ...Object.fromEntries(row.map((value, j) => [`c${String(j)}`, value])),
  }));
  return { type: "table", id: asString(props["id"], "matrix-heat"), columns, rows };
}
