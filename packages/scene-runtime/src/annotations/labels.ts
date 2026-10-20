import type { Frame } from "../frame/index.js";
import { placeLabels } from "../layout/index.js";
import type { LabelRequest } from "../layout/index.js";
import { asString, type Props } from "../props/read.js";
import { pointOf } from "./point.js";

const CHAR_WIDTH = 7;
const LABEL_HEIGHT = 14;

/** Text positions chosen jointly so labels do not overlap each other (R-11 §4 `labels: auto`). */
export type Placements = ReadonlyMap<Props, { readonly x: number; readonly y: number }>;

/**
 * Greedy collision-free placement of every `text` annotation inside the plot rectangle.
 * O(n log n) for n text annotations (sort + uniform grid), see `placeLabels`.
 */
export function placeTexts(texts: readonly Props[], frame: Frame): Placements {
  const requests: LabelRequest[] = texts.map((a, i) => {
    const at = pointOf(a["at"]);
    return {
      id: String(i),
      anchor: { x: frame.px(at.x), y: frame.py(at.y) },
      width: asString(a["text"], "").length * CHAR_WIDTH,
      height: LABEL_HEIGHT,
    };
  });
  const { plot } = frame;
  const bounds = { x: plot.left, y: plot.top, width: plot.right - plot.left, height: plot.bottom - plot.top };
  const placed = placeLabels(requests, [], bounds);
  return new Map(placed.flatMap((p) => {
    const text = texts[Number(p.id)];
    return text ? [[text, { x: p.x, y: p.y + LABEL_HEIGHT - 3 }] as const] : [];
  }));
}
