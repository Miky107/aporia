import { round, type VNode } from "../../vdom/index.js";
import { uiText } from "./text.js";
import { SURFACE } from "./tones.js";
import type { Layering } from "./layered.js";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface BoxSizes {
  readonly maxW: number;
  readonly maxH: number;
  readonly gap: number;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(Math.max(v, lo), Math.max(lo, hi));

/** O(V) Boxes of a layered graph: one row per layer, the nodes of a row sharing the width evenly; always inside the region. */
export function placeLayers(
  layering: Layering,
  width: number,
  height: number,
  sizes: BoxSizes,
): Map<string, Box> {
  const boxes = new Map<string, Box>();
  const rowH = height / Math.max(layering.layers.length, 1);
  const boxH = Math.max(Math.min(sizes.maxH, rowH - sizes.gap), 6);
  layering.layers.forEach((row, r) => {
    const slot = width / Math.max(row.length, 1);
    const boxW = Math.max(Math.min(sizes.maxW, slot - sizes.gap), 6);
    row.forEach((id, i) => {
      const x = clamp(slot * i + (slot - boxW) / 2, 0, width - boxW);
      const y = clamp(r * rowH + (rowH - boxH) / 2, 0, height - boxH);
      boxes.set(id, { x, y, w: boxW, h: boxH });
    });
  });
  return boxes;
}

export interface Segment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

const cx = (b: Box): number => b.x + b.w / 2;
const cy = (b: Box): number => b.y + b.h / 2;

/** O(1) Connector between two boxes: bottom to top going down, top to bottom going up, side to side on one row. */
export function connect(a: Box, b: Box): Segment {
  if (Math.abs(cy(a) - cy(b)) < 1) {
    const right = cx(a) <= cx(b);
    return { x1: right ? a.x + a.w : a.x, y1: cy(a), x2: right ? b.x : b.x + b.w, y2: cy(b) };
  }
  const down = cy(a) < cy(b);
  return { x1: cx(a), y1: down ? a.y + a.h : a.y, x2: cx(b), y2: down ? b.y : b.y + b.h };
}

const HEAD = 7;
const SPREAD = 0.45;

/** O(1) SVG path of a line with an arrowhead at its end. */
export function arrowPath(s: Segment): string {
  const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
  const wing = (sign: number): string =>
    `L${String(round(s.x2 - HEAD * Math.cos(angle + sign * SPREAD)))} ${String(round(s.y2 - HEAD * Math.sin(angle + sign * SPREAD)))}`;
  return `M${String(round(s.x1))} ${String(round(s.y1))}L${String(round(s.x2))} ${String(round(s.y2))}${wing(1)}M${String(round(s.x2))} ${String(round(s.y2))}${wing(-1)}`;
}

/** O(1) Midpoint of a connector, where its text label sits. */
export const midpoint = (s: Segment): { x: number; y: number } => ({
  x: (s.x1 + s.x2) / 2,
  y: (s.y1 + s.y2) / 2,
});

/** O(1) A label with a white halo so it stays legible over lines. */
export const haloText = (x: number, y: number, content: string, fill: string): VNode =>
  uiText(
    {
      x,
      y,
      "text-anchor": "middle",
      "font-size": 10,
      fill,
      stroke: SURFACE,
      "stroke-width": 3,
      "paint-order": "stroke",
    },
    content,
  );
