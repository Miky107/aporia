import { formatNumber } from "../../format/number.js";
import { templateOf, type Locale } from "../../i18n/locale.js";
import { asString, type Props } from "../../props/read.js";
import { charsFitting, wrapLines } from "../shared/ellipsis.js";
import { PROV_KEY, hasProvenance, provenanceOf, sealText } from "./marks.js";
import { columnsOf, rowsOf, type Column } from "./rows.js";

export const PAD = 12;
export const ROW = 22;
export const HEADER = 30;
/** Extra height of each wrapped line after a row's first. */
export const LINE = 14;
/** Average advance of the 10.5px monospace cells, and the gap kept between two columns. */
const CHAR = 10.5 * 0.6;
const GUTTER = 8;
/** Bounds of the automatic weight of a column, in characters: a short code column is not starved, a prose one not greedy. */
const MIN_WEIGHT = 4;
const MAX_WEIGHT = 28;
/** Most lines a cell wraps to; tighter regions fall back to fewer before any row is cut. */
const MAX_LINES = 3;
/** A column is kept wide enough for words up to this many characters; longer ones are cut. */
const MAX_WORD = 12;

export interface TableLayout {
  readonly columns: readonly Column[];
  /** Left edge and width of each column. */
  readonly xs: readonly number[];
  readonly widths: readonly number[];
  /** The rows that fit, their wrapped cell lines, top edge and height. */
  readonly rows: readonly Props[];
  readonly lines: readonly (readonly string[])[][];
  readonly tops: readonly number[];
  readonly heights: readonly number[];
  readonly cut: number;
}

/** O(1) A cell's whole text: numbers in the person's format, the seal column as glyph and word. */
export function cellText(row: Props, key: string, locale: Locale): string {
  if (key === PROV_KEY) {
    const prov = provenanceOf(row);
    return prov === undefined ? "" : sealText(prov, locale);
  }
  const value = row[key];
  return typeof value === "number" ? formatNumber(value, locale) : asString(value, "");
}

/** O(1) A header's text, with its unit in parentheses. */
export const headerText = (column: Column): string =>
  column.unit === "" ? column.label : `${column.label} (${column.unit})`;

/** O(rows) The declared columns, plus the seal column when any row carries a provenance. */
function columnsShown(props: Props, rows: readonly Props[], locale: Locale): Column[] {
  const declared = columnsOf(props);
  if (!hasProvenance(rows)) return declared;
  const label = templateOf(locale, "column.provenance");
  return [...declared, { key: PROV_KEY, label, unit: "", width: undefined }];
}

/** O(rows) A column's weight by content: its longest text, clamped, so long prose gets the room. */
function contentWeight(column: Column, rows: readonly Props[], locale: Locale): number {
  const longest = Math.max(
    headerText(column).length,
    ...rows.map((r) => cellText(r, column.key, locale).length),
  );
  return Math.min(Math.max(longest, MIN_WEIGHT), MAX_WEIGHT);
}

/** O(rows) The narrowest a column may get: its longest word (a seal is one word with its glyph), capped, in pixels. */
function floorOf(column: Column, rows: readonly Props[], locale: Locale): number {
  const units = rows.flatMap((r) => {
    const text = cellText(r, column.key, locale);
    return column.key === PROV_KEY ? [text] : text.split(/\s+/);
  });
  const longest = Math.max(0, ...units.map((u) => u.length));
  return Math.min(longest, MAX_WORD) * CHAR + GUTTER;
}

const sum = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/**
 * O(columns^2) `total` shared by weight, but no column under its floor: columns that would be are held at it and the
 * rest share what is left. When even the floors do not fit, they shrink together.
 */
export function shareWidths(
  weights: readonly number[],
  floors: readonly number[],
  total: number,
): number[] {
  if (sum(floors) >= total) return floors.map((f) => (total * f) / (sum(floors) || 1));
  const held = new Set<number>();
  for (;;) {
    const free = total - sum(floors.filter((_, i) => held.has(i)));
    const share = sum(weights.filter((_, i) => !held.has(i))) || 1;
    const widths = weights.map((w, i) => (held.has(i) ? (floors[i] ?? 0) : (free * w) / share));
    const under = widths.flatMap((w, i) => (!held.has(i) && w < (floors[i] ?? 0) ? [i] : []));
    if (under.length === 0) return widths;
    for (const i of under) held.add(i);
  }
}

/**
 * O(rows * columns) Column widths sharing `total` pixels: by the author's `width` weights when any column has one (the
 * others count 1), else by the length of their text; either way no column is narrower than its longest word.
 */
function widthsOf(
  columns: readonly Column[],
  rows: readonly Props[],
  total: number,
  locale: Locale,
): number[] {
  const authored = columns.some((c) => c.width !== undefined);
  const weights = columns.map((c) => (authored ? (c.width ?? 1) : contentWeight(c, rows, locale)));
  return shareWidths(
    weights,
    columns.map((c) => floorOf(c, rows, locale)),
    total,
  );
}

/** O(1) Height of a row whose tallest cell has `lines` lines. */
export const rowHeight = (lines: number): number => ROW + Math.max(lines - 1, 0) * LINE;

/** O(rows * columns) Each row's cells wrapped to at most `maxLines` lines of their column. */
const wrapped = (
  rows: readonly Props[],
  columns: readonly Column[],
  widths: readonly number[],
  input: {
    readonly locale: Locale;
    readonly maxLines: number;
  },
): string[][][] =>
  rows.map((row) =>
    columns.map((c, i) =>
      wrapLines(
        cellText(row, c.key, input.locale),
        charsFitting((widths[i] ?? 0) - GUTTER, CHAR),
        input.maxLines,
      ),
    ),
  );

/** O(rows) How many leading rows of these heights fit below the header. */
function fitting(heights: readonly number[], height: number): number {
  let y = HEADER + PAD;
  let n = 0;
  for (const h of heights) {
    if (y + h > height) break;
    y += h;
    n++;
  }
  return n;
}

const heightsOf = (lines: readonly (readonly string[])[][]): number[] =>
  lines.map((cells) => rowHeight(Math.max(1, ...cells.map((c) => c.length))));

/**
 * O(rows * columns * MAX_LINES) Columns sized by content (or the author's weights) and cells wrapped to as many lines as
 * still let every row fit: three, then two, then one; only then are the last rows cut.
 */
export function layoutTable(
  props: Props,
  box: { readonly width: number; readonly height: number; readonly locale: Locale },
): TableLayout {
  const all = rowsOf(props);
  const columns = columnsShown(props, all, box.locale);
  const widths = widthsOf(columns, all, box.width - 2 * PAD, box.locale);
  const xs = widths.map((_, i) => PAD + widths.slice(0, i).reduce((a, b) => a + b, 0));
  let lines: string[][][] = [];
  let heights: number[] = [];
  for (let maxLines = MAX_LINES; maxLines >= 1; maxLines--) {
    lines = wrapped(all, columns, widths, { locale: box.locale, maxLines });
    heights = heightsOf(lines);
    if (fitting(heights, box.height) === all.length) break;
  }
  const shown = fitting(heights, box.height);
  const tops = heights
    .slice(0, shown)
    .map((_, r) => HEADER + heights.slice(0, r).reduce((a, b) => a + b, 0));
  return {
    columns,
    xs,
    widths,
    rows: all.slice(0, shown),
    lines: lines.slice(0, shown),
    tops,
    heights: heights.slice(0, shown),
    cut: all.length - shown,
  };
}
