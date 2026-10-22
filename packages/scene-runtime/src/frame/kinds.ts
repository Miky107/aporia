import type { Props } from "../props/read.js";
import { buildFrame, type Frame } from "./frame.js";
import { buildLineFrame } from "./line.js";

const BUILDERS: Readonly<Record<string, (props: Props, width: number, height: number) => Frame>> = {
  axes: buildFrame,
  "number-line": buildLineFrame,
};

/** O(1) Whether a primitive of `type` sets the coordinates the marks of its scene or region draw in. */
export const isFrameType = (type: unknown): boolean =>
  typeof type === "string" && Object.hasOwn(BUILDERS, type);

/** O(ticks) The frame a frame primitive sets at this size; undefined for any other primitive. */
export function frameOf(
  props: Props | undefined,
  width: number,
  height: number,
): Frame | undefined {
  const type = props?.["type"];
  if (!props || typeof type !== "string" || !Object.hasOwn(BUILDERS, type)) return undefined;
  return BUILDERS[type]?.(props, width, height);
}
