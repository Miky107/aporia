import { apply, boundsOf, compose, type Bounds, type Matrix, type Pt } from "./geometry.js";
import { matrixOf, neutralOf, poseFrom, sweepOf, type Pose } from "./kinematics.js";
import type { Assembly, Callout, Piece } from "./model.js";
import { contourOf } from "./shapes.js";

/** Space kept between the drawing and the canvas edge. */
export const MARGIN = 12;
/** Share of the width a callout column takes, capped in pixels. */
const GUTTER_SHARE = 0.27;
const GUTTER_MAX = 190;
/** Space between a callout column and the drawing it labels. */
const COLUMN_GAP = 8;
/** Room added around the pieces before they are fitted. */
const PAD = 0.06;

export interface Frame {
  /** Box units to pixels: uniform scale plus offset. */
  readonly fit: Matrix;
  readonly scale: number;
  /** Where the pieces are drawn. */
  readonly drawing: Bounds;
  /** Callout columns; zero width when a side has none. */
  readonly left: Bounds;
  readonly right: Bounds;
}

/** O(V) Box-unit points that bound a piece in a pose. */
function posedPoints(p: Piece, pose: Pose): Pt[] {
  if (p.shape === "band") {
    const ends: [Pt | undefined, string | undefined][] = [
      [p.from, p.fromJoint ?? p.joint],
      [p.to, p.toJoint ?? p.joint],
    ];
    return ends.flatMap(([q, j]) => (q === undefined ? [] : [apply(matrixOf(pose, j), q)]));
  }
  const m = matrixOf(pose, p.joint);
  return (contourOf(p)?.pts ?? []).map((q) => apply(m, q));
}

/** O(J) The poses the frame must hold: as drawn, then each joint alone at the ends and middle of its own limits. */
function sweptPoses(a: Assembly): Pose[] {
  const rest = poseFrom(a, neutralOf);
  const swept = a.joints.flatMap((joint) =>
    sweepOf(joint).map((v) => poseFrom(a, (j) => (j.id === joint.id ? v : neutralOf(j)))),
  );
  return [rest, ...swept];
}

/** Box-unit points drawn beside the pieces in a pose (arrow tips), held by the frame like the pieces. */
export type Extra = (pose: Pose) => readonly Pt[];

/** O(J*P*V) Box-unit bounds of everything drawn across the swept poses, padded, so moving a joint never rescales the figure. */
function contentBounds(a: Assembly, extra: Extra | undefined): Bounds {
  const pieces = sweptPoses(a).flatMap((pose) => [
    ...a.pieces.flatMap((p) => posedPoints(p, pose)),
    ...(extra?.(pose) ?? []),
  ]);
  // A slide track moves pieces relative to its first point, so the swept poses already hold it; its points are not positions.
  const pts = [...pieces, ...a.notes.map((n) => n.at)];
  const b = boundsOf(
    pts.length > 0
      ? pts
      : [
          { x: 0, y: 0 },
          { x: 100, y: 100 },
        ],
  );
  const w = Math.max(b.w, 10);
  const h = Math.max(b.h, 10);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return {
    x: cx - (w * (1 + PAD * 2)) / 2,
    y: cy - (h * (1 + PAD * 2)) / 2,
    w: w * (1 + PAD * 2),
    h: h * (1 + PAD * 2),
  };
}

/** O(C) How many callouts sit on each side: by where their piece is, balanced so neither side holds more than half plus one. */
export function sideOf(
  callouts: readonly Callout[],
  anchorX: (c: Callout) => number,
  middle: number,
): readonly ("left" | "right")[] {
  const sides = callouts.map((c) => (anchorX(c) < middle ? "left" : "right"));
  const cap = Math.ceil(callouts.length / 2) + 1;
  const order = callouts
    .map((c, i) => i)
    .sort(
      (i, j) =>
        Math.abs(anchorX(callouts[i] as Callout) - middle) -
        Math.abs(anchorX(callouts[j] as Callout) - middle),
    );
  for (const side of ["left", "right"] as const) {
    const other = side === "left" ? "right" : "left";
    for (const i of order)
      if (sides.filter((s) => s === side).length > cap && sides[i] === side) sides[i] = other;
  }
  return sides;
}

/** Pixel widths of the callout columns (0 = no column) and what else the frame must hold. */
export interface FrameNeed {
  readonly left: number;
  readonly right: number;
  readonly extra?: Extra | undefined;
}

/**
 * O(J*P*V) Fits the pieces uniformly, then centres them together with their callout columns: each column is as wide as
 * its labels ask (capped), and sits right against the drawing instead of at the canvas edge. `need` is in pixels; 0 = no column.
 */
export function frameFor(a: Assembly, width: number, height: number, need: FrameNeed): Frame {
  const cap = Math.min(width * GUTTER_SHARE, GUTTER_MAX);
  const lw = Math.min(Math.max(need.left, 0), cap);
  const rw = Math.min(Math.max(need.right, 0), cap);
  const gl = lw > 0 ? COLUMN_GAP : 0;
  const gr = rw > 0 ? COLUMN_GAP : 0;
  const area = {
    w: Math.max(width - 2 * MARGIN - lw - rw - gl - gr, 20),
    h: Math.max(height - 2 * MARGIN, 20),
  };
  const c = contentBounds(a, need.extra);
  const scale = Math.min(area.w / c.w, area.h / c.h);
  const dw = c.w * scale;
  const x0 = (width - (lw + gl + dw + gr + rw)) / 2;
  const drawing = {
    x: x0 + lw + gl,
    y: MARGIN + (area.h - c.h * scale) / 2,
    w: dw,
    h: c.h * scale,
  };
  const fit: Matrix = [scale, 0, 0, scale, drawing.x - c.x * scale, drawing.y - c.y * scale];
  return {
    fit,
    scale,
    drawing,
    left: { x: x0, y: MARGIN, w: lw, h: area.h },
    right: { x: drawing.x + dw + gr, y: MARGIN, w: rw, h: area.h },
  };
}

/** O(1) A box-unit transform re-expressed in pixels: fit, then the motion, then back. */
export function inPixels(frame: Frame, m: Matrix): Matrix {
  const [s, , , , ox, oy] = frame.fit;
  return compose(frame.fit, compose(m, [1 / s, 0, 0, 1 / s, -ox / s, -oy / s]));
}

export const toPx = (frame: Frame, p: Pt): Pt => apply(frame.fit, p);
