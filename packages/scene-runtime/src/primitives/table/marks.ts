import { templateOf, type Locale } from "../../i18n/locale.js";
import type { ExpressionEvaluator } from "../../model/evaluator.js";
import { resolveToneWhen, toneWhenOf } from "../../props/dynamic.js";
import { asString, oneOf, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Box } from "../shared/boxes.js";
import { stringsOf } from "../shared/records.js";
import { monoText } from "../shared/text.js";
import { ACCENT_SOFT, color, type Tone } from "../shared/tones.js";

export const PROVENANCE = [
  "person",
  "person-figure",
  "measured",
  "assumed",
  "source",
  "computed",
  "aporia",
] as const;
export type Provenance = (typeof PROVENANCE)[number];

/** A shape per seal, so a row's origin never rests on colour; the word beside it carries the meaning. All from Geometric
 * Shapes, which the monospace face carries (a dingbat fell back to another font). */
const GLYPHS: Readonly<Record<Provenance, string>> = {
  person: "●",
  "person-figure": "◐",
  measured: "◆",
  assumed: "◇",
  source: "■",
  computed: "▲",
  aporia: "○",
};

/** Key of the virtual column that shows the seal. */
export const PROV_KEY = "_prov";

/** O(1) The seal of a row, when it carries a known one. */
export function provenanceOf(row: Props): Provenance | undefined {
  const value = row[PROV_KEY];
  return PROVENANCE.find((p) => p === value);
}

/** O(1) Glyph and word of a seal (`◆ measured`); the word comes from the catalog, so a host can translate it. */
export const sealText = (prov: Provenance, locale: Locale): string =>
  `${GLYPHS[prov]} ${templateOf(locale, `prov.${prov}`)}`;

/** O(rows) Whether any row carries a seal (the seal column is added only then). */
export const hasProvenance = (rows: readonly Props[]): boolean =>
  rows.some((r) => provenanceOf(r) !== undefined);

/** O(rows + ids) Indexes of the rows that are new against `diffFrom`: named by `_id` and absent from the earlier version. */
export function newRows(props: Props, rows: readonly Props[]): ReadonlySet<number> {
  if (!Array.isArray(props["diffFrom"])) return new Set();
  const before = new Set(stringsOf(props["diffFrom"]));
  const fresh = rows.flatMap((row, i) => {
    const id = asString(row["_id"], "");
    return id !== "" && !before.has(id) ? [i] : [];
  });
  return new Set(fresh);
}

/**
 * O(1) A new row: a wash that flashes once and settles (held still under reduced motion), plus a `+` in the margin so
 * the mark is not colour alone.
 */
export function newMark(id: string, band: Box, reducedMotion: boolean): VNode[] {
  const flash = reducedMotion
    ? []
    : [
        h("animate", {
          attributeName: "fill-opacity",
          values: "0.9;0.45",
          dur: "1.6s",
          fill: "freeze",
          repeatCount: 1,
        }),
      ];
  return [
    h(
      "rect",
      {
        "data-new": id,
        x: band.x,
        y: band.y,
        width: band.w,
        height: band.h,
        fill: ACCENT_SOFT,
        "fill-opacity": 0.45,
      },
      flash,
    ),
    monoText({ x: 2, y: band.y + 16, fill: color("accent"), "font-weight": 700 }, "+"),
  ];
}

const ROW_TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];

/**
 * O(expression) The tone of a row's text this frame: `_toneWhen` (the shared tone-by-value shape) over `_tone`; ink
 * when neither is set. A condition that cannot be evaluated keeps `_tone`.
 */
export function rowTone(row: Props, evaluate: ExpressionEvaluator): Tone {
  const own = oneOf(row["_tone"], ROW_TONES, "ink");
  const rule = toneWhenOf(row["_toneWhen"]);
  return rule === undefined ? own : oneOf(resolveToneWhen(rule, evaluate, own), ROW_TONES, own);
}
