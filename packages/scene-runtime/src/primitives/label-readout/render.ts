import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { Derived, RenderCtx } from "../types.js";
import { monoText } from "../shared/text.js";
import { color, SURFACE, type Tone } from "../shared/tones.js";
import { chipNode, chipWidth, monoWidth } from "./chip.js";
import { deriveReadout } from "./derive.js";
import { readoutUnit, readoutValueText } from "./describe.js";
import { readoutPosition } from "./position.js";
import { readoutLine, withUnit } from "./text.js";

const SIZE = 11.5;
const TONES: readonly Tone[] = ["ink", "accent", "tension", "muted"];

/** O(1) The value's tone this frame (`toneWhen` is already resolved into `tone`); ink when unset or unknown. */
const toneOf = (props: Props): Tone => TONES.find((t) => t === props["tone"]) ?? "ink";

/** O(|text|) The readout as one monospace line in its corner (`x = 2`, `flexion: 30°`), with a halo in the surface. */
function lineNode(props: Props, derived: Derived, ctx: RenderCtx): VNode {
  const line = readoutLine(props, readoutValueText(props, derived, ctx), readoutUnit(props));
  const { x, bottom, anchor } = readoutPosition(props, ctx, monoWidth(line, SIZE));
  // A halo in the figure surface keeps the readout legible where it crosses a curve or a fill.
  const halo = {
    stroke: SURFACE,
    "stroke-width": 3,
    "paint-order": "stroke",
    "stroke-linejoin": "round",
  };
  const attrs = {
    x,
    y: bottom - 4,
    "text-anchor": anchor,
    fill: color(toneOf(props)),
    "font-size": SIZE,
  };
  return monoText({ ...attrs, ...halo }, line);
}

/** O(|text|) The readout as a chip in its corner: the muted label, then the value and its unit. */
function chipOf(props: Props, derived: Derived, ctx: RenderCtx): VNode {
  const chip = {
    label: asString(props["label"], ""),
    value: withUnit(readoutValueText(props, derived, ctx), readoutUnit(props)),
    tone: toneOf(props),
  };
  const width = chipWidth(chip);
  const { x, top, anchor } = readoutPosition(props, ctx, width);
  return chipNode(chip, anchor === "start" ? x : x - width, top);
}

/**
 * Monospace `label: value unit` (an equation `x = 2` for a symbol label, or the `format` template) in a corner of the
 * frame; a chipped readout is drawn as a chip and carries its chip text in `data-chip`.
 */
export function renderReadout(props: Props, ctx: RenderCtx): VNode[] {
  const derived = deriveReadout(props, ctx);
  const chip = typeof derived["chip"] === "string" ? derived["chip"] : undefined;
  const node = chip === undefined ? lineNode(props, derived, ctx) : chipOf(props, derived, ctx);
  return [
    h(
      "g",
      { "data-primitive": "label-readout", "data-id": String(props["id"]), "data-chip": chip },
      [node],
    ),
  ];
}
