import type { DerivedChip } from "@aporia/core";
import { formatReadout } from "../format/number.js";
import type { Locale } from "../i18n/locale.js";
import {
  CHIP_GAP,
  CHIP_HEIGHT,
  chipNode,
  chipWidth,
  type ChipText,
} from "../primitives/label-readout/chip.js";
import { withUnit } from "../primitives/label-readout/text.js";
import { h, type VNode } from "../vdom/index.js";

const PAD = 8;
const TOP = 4;

/** What the chips are drawn on: the canvas width and the locale numbers are written in. */
export interface ChipCanvas {
  readonly width: number;
  readonly locale: Locale;
}

/** O(chips) The text of every chip whose value the model computed; one it could not compute is left out. */
function textsOf(
  chips: readonly DerivedChip[],
  values: Readonly<Record<string, number>>,
  locale: Locale,
): ChipText[] {
  return chips.flatMap((chip) => {
    const value = values[chip.name];
    if (value === undefined || !Number.isFinite(value)) return [];
    const unit = chip.unit === "1" ? "" : chip.unit;
    return [
      {
        label: chip.label,
        value: withUnit(formatReadout(value, locale, chip.precision ?? 2), unit),
      },
    ];
  });
}

/** O(chips) The chips split into rows that fit the width between the paddings, in declaration order. */
function rowsOf(texts: readonly ChipText[], width: number): ChipText[][] {
  const rows: ChipText[][] = [];
  let used = Number.POSITIVE_INFINITY;
  for (const text of texts) {
    const w = chipWidth(text);
    if (used + CHIP_GAP + w > width - 2 * PAD) {
      rows.push([]);
      used = -CHIP_GAP;
    }
    rows[rows.length - 1]?.push(text);
    used += CHIP_GAP + w;
  }
  return rows;
}

/**
 * O(chips) `model.derived` values marked `chip: true`, as compact chips along the top edge of the figure, right
 * aligned and wrapping onto a new row when the width runs out, so the reading stays in the figure (docs/UX.md §3).
 */
export function modelChipNodes(
  chips: readonly DerivedChip[] | undefined,
  values: Readonly<Record<string, number>>,
  canvas: ChipCanvas,
): VNode[] {
  const texts = textsOf(chips ?? [], values, canvas.locale);
  if (texts.length === 0) return [];
  const nodes = rowsOf(texts, canvas.width).flatMap((row, r) => {
    const total = row.reduce((sum, t) => sum + chipWidth(t), 0) + CHIP_GAP * (row.length - 1);
    let x = Math.max(PAD, canvas.width - PAD - total);
    return row.map((text) => {
      const node = chipNode(text, x, TOP + r * (CHIP_HEIGHT + CHIP_GAP));
      x += chipWidth(text) + CHIP_GAP;
      return node;
    });
  });
  return [h("g", { "data-key": "model-chips", "data-primitive": "model-chips" }, nodes)];
}
