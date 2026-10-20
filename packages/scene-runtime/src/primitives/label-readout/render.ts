import { asString, type Props } from "../../props/read.js";
import { h, type VNode } from "../../vdom/index.js";
import type { RenderCtx } from "../types.js";
import { monoText } from "../shared/text.js";
import { color } from "../shared/tones.js";
import { deriveReadout } from "./derive.js";
import { readoutValueText } from "./describe.js";
import { readoutPosition } from "./position.js";

/** Monospace `label = value unit` in a corner of the frame. */
export function renderReadout(props: Props, ctx: RenderCtx): VNode[] {
  const derived = deriveReadout(props, ctx);
  const label = asString(props["label"], "");
  const unit = asString(props["unit"], "");
  const value = `${readoutValueText(props, derived, ctx)}${unit === "" ? "" : ` ${unit}`}`;
  const { x, y, anchor } = readoutPosition(props, ctx);
  const text = monoText({ x, y, "text-anchor": anchor, fill: color("ink") }, label === "" ? value : `${label} = ${value}`);
  return [h("g", { "data-primitive": "label-readout", "data-id": String(props["id"]) }, [text])];
}
