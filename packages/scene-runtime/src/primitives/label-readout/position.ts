import { oneOf, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";

const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
type Corner = (typeof CORNERS)[number];

const LINE = 16;
const PAD = 8;

const corner = (props: Props): Corner => oneOf(props["corner"], CORNERS, "bottom-right");

/** Position of a readout: its corner of the frame, stacked below earlier readouts sharing that corner. */
export function readoutPosition(props: Props, ctx: RenderCtx): { x: number; y: number; anchor: "start" | "end" } {
  const mine = corner(props);
  const slot = ctx.primitives
    .filter((p) => p["type"] === "label-readout" && corner(p) === mine)
    .findIndex((p) => p["id"] === props["id"]);
  const box = ctx.frame?.plot ?? { left: 0, top: 0, right: ctx.width, bottom: ctx.height };
  const start = mine.endsWith("left");
  const top = mine.startsWith("top");
  return {
    x: start ? box.left + PAD : box.right - PAD,
    y: top ? box.top + 14 + slot * LINE : box.bottom - PAD - slot * LINE,
    anchor: start ? "start" : "end",
  };
}
