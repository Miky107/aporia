import { isFrameType } from "../../frame/index.js";
import { asString, type Props } from "../../props/read.js";
import { gutterFor, itemsOf } from "./items.js";

/** O(primitives) Id of the frame whose plot draws the primitive `owner`: the frame itself or the one a mark sits `on`. */
export function plotOf(owner: string, primitives: readonly Props[]): string | undefined {
  const props = primitives.find((p) => p["id"] === owner);
  if (props === undefined) return undefined;
  if (isFrameType(props["type"])) return owner;
  const on = props["on"];
  return typeof on === "string" && primitives.some((p) => p["id"] === on && isFrameType(p["type"]))
    ? on
    : undefined;
}

/**
 * O(primitives + callouts) Pixels the plot of a frame primitive leaves free on its right, gap included, for the callouts
 * that point at the frame or at a mark on it; 0 when none do. The frame is built this much narrower, before any mark is
 * plotted, so the badges in that column never cover the plot.
 */
export function plotGutter(
  frame: Props | undefined,
  primitives: readonly Props[],
  width: number,
  height = Infinity,
): number {
  if (frame === undefined) return 0;
  const id = asString(frame["id"], "");
  const drawn = new Set(
    primitives.filter((p) => p["id"] === id || p["on"] === id).map((p) => asString(p["id"], "")),
  );
  const items = primitives
    .filter((p) => p["type"] === "callouts")
    .flatMap((p) => itemsOf(p).filter((item) => drawn.has(item.owner)));
  return gutterFor(items, width, height);
}
