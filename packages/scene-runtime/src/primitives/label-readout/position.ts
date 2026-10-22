import { oneOf, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { CHIP_GAP, CHIP_HEIGHT } from "./chip.js";

const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
type Corner = (typeof CORNERS)[number];

const LINE = 16;
const PAD = 8;
/** Smallest distance from the canvas edge, so a long readout shifts inward instead of being cut off. */
const EDGE = 2;

const corner = (props: Props): Corner => oneOf(props["corner"], CORNERS, "bottom-right");

/** O(1) Height a readout takes in its corner's stack: a line of text, or a chip and its gap. */
const heightOf = (props: Props): number => (props["chip"] === true ? CHIP_HEIGHT + CHIP_GAP : LINE);

/** A readout's place: `x` on the side its anchor names, `top` and `bottom` of its band in the corner's stack. */
export interface ReadoutPlace {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
  readonly anchor: "start" | "end";
}

/**
 * O(P) Position of a readout `width` wide: its corner of the frame, stacked after earlier readouts sharing that corner,
 * and kept inside the canvas.
 */
export function readoutPosition(props: Props, ctx: RenderCtx, width: number): ReadoutPlace {
  const mine = corner(props);
  const peers = ctx.primitives.filter((p) => p["type"] === "label-readout" && corner(p) === mine);
  const slot = peers.findIndex((p) => p["id"] === props["id"]);
  const offset = peers.slice(0, Math.max(slot, 0)).reduce((sum, p) => sum + heightOf(p), 0);
  const box = ctx.frame?.plot ?? { left: 0, top: 0, right: ctx.width, bottom: ctx.height };
  const start = mine.endsWith("left");
  const height = heightOf(props);
  const top = mine.startsWith("top")
    ? box.top + 2 + offset
    : box.bottom - PAD + 4 - offset - height;
  const x = start
    ? Math.min(Math.max(box.left + PAD, EDGE), ctx.width - EDGE - width)
    : Math.max(Math.min(box.right - PAD, ctx.width - EDGE), EDGE + width);
  return { x, top, bottom: top + height, anchor: start ? "start" : "end" };
}
