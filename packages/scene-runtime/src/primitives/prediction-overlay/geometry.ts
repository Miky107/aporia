import type { Frame } from "../../frame/index.js";
import type { Sample } from "../../model/index.js";
import { isFiniteNumber, oneOf, type Props } from "../../props/read.js";
import { polylineOf } from "./polyline.js";

export type GhostAxis = "x" | "y";

/** The ghost in pixels: a drawn stroke, or the line a number marks across the plot. */
export interface Ghost {
  readonly points: readonly Sample[];
  /** Which axis a number marks; undefined for a drawn stroke. */
  readonly axis?: GhostAxis;
}

/** O(1) The axis a value prediction marks: `axis` when given, else x on a number line and y on axes. */
export const ghostAxisOf = (props: Props, frame: Frame): GhostAxis =>
  oneOf<GhostAxis>(props["axis"], ["x", "y"], frame.line ? "x" : "y");

function valueLine(value: number, axis: GhostAxis, frame: Frame): Sample[] {
  const { plot } = frame;
  if (axis === "x") {
    const x = frame.px(value);
    return [
      { x, y: plot.top },
      { x, y: plot.bottom },
    ];
  }
  const y = frame.py(value);
  return [
    { x: plot.left, y },
    { x: plot.right, y },
  ];
}

/** O(points) The dashed ghost of a prediction in pixels, or undefined when there is nothing to draw yet. */
export function ghostOf(props: Props, frame: Frame): Ghost | undefined {
  const line = polylineOf(props["polyline"]);
  if (line.length > 1) return { points: line.map((p) => ({ x: frame.px(p.x), y: frame.py(p.y) })) };
  const value = props["value"];
  if (!isFiniteNumber(value)) return undefined;
  const axis = ghostAxisOf(props, frame);
  const points = valueLine(value, axis, frame);
  return points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    ? { points, axis }
    : undefined;
}
