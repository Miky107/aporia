import { h, type VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { color, GRID_LINE, SURFACE, TEXT_MUTED, type Tone } from "../shared/tones.js";

/** Height of a chip and the gap between stacked chips. */
export const CHIP_HEIGHT = 18;
export const CHIP_GAP = 4;
const LABEL_SIZE = 10;
const VALUE_SIZE = 11.5;
/** Advance of a monospace glyph per pixel of font size. */
const MONO_ADVANCE = 0.6;
const INSET = 6;

/** A chip's content: a muted label, then the value in ink. */
export interface ChipText {
  readonly label: string;
  readonly value: string;
  /** Colour of the value; ink by default. */
  readonly tone?: Tone;
}

/** O(|text|) Width of a monospace line at a font size. */
export const monoWidth = (text: string, size: number): number =>
  Array.from(text).length * size * MONO_ADVANCE;

/** O(|text|) Width of a whole chip, insets included. */
export function chipWidth({ label, value }: ChipText): number {
  const gap = label === "" ? 0 : LABEL_SIZE * MONO_ADVANCE;
  return monoWidth(label, LABEL_SIZE) + gap + monoWidth(value, VALUE_SIZE) + 2 * INSET;
}

/**
 * O(|text|) A compact chip with its top-left corner at (x, y): a hairline pill on the figure surface holding the label
 * and the value, so a reading stays legible over curves and fills without a glow.
 */
export function chipNode(chip: ChipText, x: number, y: number): VNode {
  const width = chipWidth(chip);
  const base = y + CHIP_HEIGHT / 2 + 4;
  const labelEnd = x + INSET + monoWidth(chip.label, LABEL_SIZE);
  const valueX = chip.label === "" ? x + INSET : labelEnd + LABEL_SIZE * MONO_ADVANCE;
  return h("g", { "data-chip-node": "" }, [
    h("rect", {
      x,
      y,
      width,
      height: CHIP_HEIGHT,
      rx: CHIP_HEIGHT / 2,
      fill: SURFACE,
      stroke: GRID_LINE,
      "stroke-width": 1,
    }),
    ...(chip.label === ""
      ? []
      : [
          monoText(
            { x: x + INSET, y: base, fill: TEXT_MUTED, "font-size": LABEL_SIZE },
            chip.label,
          ),
        ]),
    monoText(
      { x: valueX, y: base, fill: color(chip.tone ?? "ink"), "font-size": VALUE_SIZE },
      chip.value,
    ),
  ]);
}
