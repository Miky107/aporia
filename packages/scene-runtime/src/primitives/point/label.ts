import { isFiniteNumber, isRecord, oneOf, type Props } from "../../props/read.js";
import type { Sample } from "../../model/index.js";
import { ellipsize } from "../shared/ellipsis.js";
import { boxHitsStroke, type Box, type Stroke } from "../shared/hit.js";
import { CHAR_W } from "../text-frame/layout.js";
import { placeLabel } from "../vector/label.js";

export type Compass = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
type Anchor = Compass | "auto";

const GAP = 8;
const EDGE = 4;
/** Height of the 12px label above its baseline, and the descent kept below it. */
const ASCENT = 12;
const DESCENT = 3;
/** Order auto tries when the default side sits on a line: the corners first, then the sides. */
const TRIES: readonly Compass[] = ["ne", "nw", "se", "sw", "e", "w", "n", "s"];
const ANCHORS: readonly Anchor[] = ["auto", ...TRIES];

export interface PointLabel {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "middle" | "end";
}

/** Where the label goes and what it must not sit on. */
export interface LabelRoom {
  readonly width: number;
  readonly height: number;
  readonly obstacles: readonly Stroke[];
}

const sideOf = (c: Compass, east: string, west: string): number =>
  c.includes(east) ? 1 : c.includes(west) ? -1 : 0;

/** O(1) The label on one side of the dot: beside it east or west, above it north, below it south. */
function toward(compass: Compass, dot: Sample, text: string): PointLabel {
  const sx = sideOf(compass, "e", "w");
  const sy = sideOf(compass, "s", "n");
  const anchor = sx > 0 ? "start" : sx < 0 ? "end" : "middle";
  const y = sy < 0 ? dot.y - GAP : sy > 0 ? dot.y + GAP + ASCENT : dot.y + ASCENT / 2 - 2;
  return { text, x: dot.x + sx * GAP, y, anchor };
}

/** O(1) The pixel box a label covers. */
export function labelBox(label: PointLabel): Box {
  const w = label.text.length * CHAR_W;
  const left =
    label.anchor === "start" ? label.x : label.anchor === "end" ? label.x - w : label.x - w / 2;
  return { left, top: label.y - ASCENT, right: left + w, bottom: label.y + DESCENT };
}

const fits = (box: Box, room: LabelRoom): boolean =>
  box.left >= EDGE && box.right <= room.width - EDGE && box.top >= 0 && box.bottom <= room.height;

const clear = (label: PointLabel, room: LabelRoom): boolean => {
  const box = labelBox(label);
  return !room.obstacles.some((stroke) => boxHitsStroke(box, stroke));
};

/** O(1) A pixel nudge from `offset: {dx, dy}`. */
function nudge(label: PointLabel, offset: unknown): PointLabel {
  if (!isRecord(offset)) return label;
  const dx = isFiniteNumber(offset["dx"]) ? offset["dx"] : 0;
  const dy = isFiniteNumber(offset["dy"]) ? offset["dy"] : 0;
  return { ...label, x: label.x + dx, y: label.y + dy };
}

/** O(tries · obstacles) The default side (beside the dot, flipped at the edges) unless it sits on a line; then the first side that fits and is clear. */
function automatic(text: string, dot: Sample, room: LabelRoom): PointLabel | undefined {
  const placed = placeLabel(text, dot, room.width, room.height);
  if (!placed) return undefined;
  if (clear(placed, room)) return placed;
  const free = TRIES.map((c) => toward(c, dot, placed.text)).find(
    (label) => fits(labelBox(label), room) && clear(label, room),
  );
  return free ?? placed;
}

/**
 * O(tries · obstacles) Where a point's label sits: on the side `anchor` names, or (auto) beside the dot and moved off
 * any line it would cover; then nudged by `offset`. Undefined for an empty label.
 */
export function placePointLabel(
  label: string,
  dot: Sample,
  props: Props,
  room: LabelRoom,
): PointLabel | undefined {
  const text = ellipsize(label, Math.floor((room.width - 2 * EDGE) / CHAR_W));
  if (text === "") return undefined;
  const anchor = oneOf<Anchor>(props["anchor"], ANCHORS, "auto");
  const placed = anchor === "auto" ? automatic(text, dot, room) : toward(anchor, dot, text);
  return placed && nudge(placed, props["offset"]);
}
