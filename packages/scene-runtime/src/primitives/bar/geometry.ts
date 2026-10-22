import type { Axis, Frame, Scale } from "../../frame/index.js";
import type { Props } from "../../props/read.js";

export type Orient = "vertical" | "horizontal";

/** Share of a category slot that the bar fills; the rest is the gap between bars. */
const BAR_SHARE = 0.6;

/** Where the bars go: categories along one side of the plot, values along the other axis. */
export interface BarGeometry {
  readonly orient: Orient;
  /** Pixel length of one category slot. */
  readonly slot: number;
  /** Bar thickness across its slot. */
  readonly thickness: number;
  /** Pixel coordinate of the value the bars grow from (0, or the low end of a log axis). */
  readonly baseline: number;
  /** Value-axis scale and its axis. */
  readonly scale: Scale;
  readonly axis: Axis;
  /** Pixel centre of slot `i` along the category side. */
  readonly center: (index: number) => number;
}

const clamp = (value: number, lo: number, hi: number): number => Math.min(Math.max(value, lo), hi);

/** O(1) The value the bars start from: 0 on a linear axis (clamped into range), the low bound on a log axis. */
export function baseValue(axis: Axis): number {
  const [lo, hi] = axis.range;
  return axis.kind === "log" ? lo : clamp(0, lo, hi);
}

/** O(1) True when `value` has a place on the value axis (a log axis drops zero and negatives). */
export const drawable = (axis: Axis, value: number): boolean => axis.kind !== "log" || value > 0;

/** O(1) The orientation a bar props asks for. */
export const orientOf = (props: Props): Orient =>
  props["orient"] === "horizontal" ? "horizontal" : "vertical";

/** O(1) Category slots and value scale for `count` bars in the given orientation. */
export function geometryOf(frame: Frame, orient: Orient, count: number): BarGeometry {
  const { plot } = frame;
  const vertical = orient === "vertical";
  const [start, end] = vertical ? [plot.left, plot.right] : [plot.top, plot.bottom];
  const slot = (end - start) / Math.max(count, 1);
  const axis = vertical ? frame.y : frame.x;
  const scale = vertical ? frame.py : frame.px;
  const [lo, hi] = vertical ? [plot.top, plot.bottom] : [plot.left, plot.right];
  return {
    orient,
    slot,
    thickness: Math.max(slot * BAR_SHARE, 1),
    baseline: clamp(scale(baseValue(axis)), lo, hi),
    scale,
    axis,
    center: (index) => start + (index + 0.5) * slot,
  };
}

/** O(1) The rectangle of a bar from the baseline to its value, in either orientation. */
export function rectOf(
  geometry: BarGeometry,
  index: number,
  value: number,
): { x: number; y: number; width: number; height: number } {
  const { baseline, thickness, center, scale, orient } = geometry;
  const end = scale(value);
  const across = center(index) - thickness / 2;
  const along = Math.min(end, baseline);
  const length = Math.abs(end - baseline);
  return orient === "vertical"
    ? { x: across, y: along, width: thickness, height: length }
    : { x: along, y: across, width: length, height: thickness };
}
