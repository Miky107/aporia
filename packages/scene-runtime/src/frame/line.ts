import { asNumber, requirePair, type Pair, type Props } from "../props/read.js";
import { requireRoom, validRange, type Axis, type Frame, type Plot } from "./frame.js";
import { makeScale } from "./scale.js";
import { ticksFor } from "./ticks.js";

/** Room on each side of the line for the end ticks' labels and the dots on them. */
const SIDE = 32;
/** The line sits this far above the middle, so its tick labels and caption fit under it. */
const LIFT = 12;
/** Half the height of the band around the line where y in [-1, 1] lands, at most. */
const BAND = 40;
/** Fewest pixels between two tick labels, so wide numbers never touch. */
const TICK_ROOM = 44;
const DEFAULT_TICKS = 10;
const MAX_TICKS = 20;
const BAND_RANGE: Pair = [-1, 1];

/** O(1) About `asked` tick intervals (rounded to a nice step by `ticksFor`), never more than the width has room for. */
const tickTarget = (asked: unknown, plot: Plot): number =>
  Math.max(
    1,
    Math.min(
      Math.round(asNumber(asked, DEFAULT_TICKS)),
      MAX_TICKS,
      Math.floor((plot.right - plot.left) / TICK_ROOM),
    ),
  );

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

/**
 * O(ticks) The frame of a `number-line`: its `range` across the canvas on one horizontal line a little above the middle.
 * The y scale maps [-1, 1] to a band around the line, so marks can stack just above or below it; y = 0 is the line.
 */
export function buildLineFrame(props: Props, width: number, height: number): Frame {
  requireRoom(width, height);
  const range = validRange(requirePair(props["range"], "number-line.range"), "number-line");
  const middle = height / 2 - LIFT;
  const band = Math.min(BAND, height / 4);
  const plot: Plot = { left: SIDE, top: middle - band, right: width - SIDE, bottom: middle + band };
  const x: Axis = {
    range,
    kind: "linear",
    scale: makeScale("linear", range, [plot.left, plot.right]),
    ticks: ticksFor("linear", range, tickTarget(props["ticks"], plot)),
    label: textOf(props["label"]),
    unit: textOf(props["unit"]),
  };
  const y: Axis = {
    range: BAND_RANGE,
    kind: "linear",
    scale: makeScale("linear", BAND_RANGE, [plot.bottom, plot.top]),
    ticks: [],
    label: undefined,
    unit: undefined,
  };
  return { width, height, plot, x, y, grid: false, px: x.scale, py: y.scale, line: true };
}
