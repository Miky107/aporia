import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { monoText } from "../shared/text.js";
import { color, SURFACE } from "../shared/tones.js";
import { deriveReadout } from "./derive.js";
import { readoutUnit, readoutValueText } from "./describe.js";
import { readoutPosition } from "./position.js";

/** Monospace `label = value unit` in a corner of the frame; a chipped readout carries its chip text in `data-chip`. */
export function renderReadout(props: Props, ctx: RenderCtx): VNode[] {
  const derived = deriveReadout(props, ctx);
  const label = asString(props["label"], "");
  const unit = readoutUnit(props);
  const value = `${readoutValueText(props, derived, ctx)}${unit === "" ? "" : ` ${unit}`}`;
  const { x, y, anchor } = readoutPosition(props, ctx);
  // A halo in the figure surface keeps the readout legible where it crosses a curve or a fill.
  const halo = {
    stroke: SURFACE,
    "stroke-width": 3,
    "paint-order": "stroke",
    "stroke-linejoin": "round",
  };
  const text = monoText(
    { x, y, "text-anchor": anchor, fill: color("ink"), "font-size": 11.5, ...halo },
    label === "" ? value : `${label} = ${value}`,
  );
  const chip = typeof derived["chip"] === "string" ? derived["chip"] : undefined;
  return [
    h(
      "g",
      { "data-primitive": "label-readout", "data-id": String(props["id"]), "data-chip": chip },
      [text],
    ),
  ];
}
