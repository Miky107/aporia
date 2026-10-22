import { asString, isRecord, RenderError, type Props } from "../../props/read.js";

export interface Column {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
  /** Relative width the author asked for; content length decides when absent. */
  readonly width: number | undefined;
}

export const MAX_COLUMNS = 8;
export const MAX_ROWS = 50;

export function columnsOf(props: Props): Column[] {
  const raw = props["columns"];
  if (!Array.isArray(raw)) throw new RenderError("table.columns must be an array");
  return (raw as unknown[])
    .filter(isRecord)
    .slice(0, MAX_COLUMNS)
    .map((c) => ({
      key: asString(c["key"], ""),
      label: asString(c["label"], asString(c["key"], "")),
      unit: asString(c["unit"], ""),
      width: typeof c["width"] === "number" && c["width"] > 0 ? c["width"] : undefined,
    }));
}

const compare = (a: unknown, b: unknown): number =>
  typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b));

/** Rows (at most 50), sorted ascending by `sortBy` when given. */
export function rowsOf(props: Props): Props[] {
  const raw = props["rows"];
  if (!Array.isArray(raw)) throw new RenderError("table.rows must be an array");
  const rows = (raw as unknown[]).filter(isRecord).slice(0, MAX_ROWS);
  const sortBy = asString(props["sortBy"], "");
  return sortBy === "" ? rows : rows.toSorted((a, b) => compare(a[sortBy], b[sortBy]));
}
