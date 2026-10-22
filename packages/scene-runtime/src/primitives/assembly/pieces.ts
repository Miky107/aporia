import { h, type VNode } from "../../vdom/index.js";
import { color, TEXT_MUTED } from "../shared/tones.js";
import {
  apply,
  band,
  boundsOf,
  centroid,
  cssMatrix,
  isIdentity,
  pointAlong,
  type Band,
  type Matrix,
  type Pt,
} from "./geometry.js";
import { matrixOf, type Pose } from "./kinematics.js";
import { inPixels, toPx, type Frame } from "./layout.js";
import { gradientId, shadowId, stopColor, type Paint } from "./materials.js";
import type { Piece } from "./model.js";
import { contourOf, contourPath, contourSamples, isPlainEllipse } from "./shapes.js";

/** How a piece shows in the current step and params. */
export interface PieceState {
  readonly lit: boolean;
  readonly dim: boolean;
  readonly active: boolean;
  /** A band's `taut` expression, when it sets one: it overrides the distance between the ends. */
  readonly taut?: boolean | undefined;
}

export interface DrawOptions {
  readonly prefix: string;
  readonly frame: Frame;
  readonly pose: Pose;
  readonly motion: boolean;
}

const ELLIPSE_SAMPLES = 16;
const DIM_OPACITY = 0.35;
/** The thinnest a stretched band gets, as a share of its width. */
const MIN_STRETCH = 0.55;
const GHOST_DASH = "4 3";

/** O(1) The ramp a piece is painted with; undefined for a ghost. */
export function paintOf(piece: Piece, state: PieceState): Paint | undefined {
  if (piece.material === "ghost") return undefined;
  if (state.active) return piece.activeTone === "tension" ? "tension" : "lit";
  return state.lit ? "lit" : piece.material;
}

/** O(1) The paint of a taut band: its `tautTone`, or its own paint when that is `plain`. */
export function tautPaint(piece: Piece, paint: Paint): Paint {
  if (piece.tautTone === "plain") return paint;
  return piece.tautTone === "accent" ? "lit" : "tension";
}

const ellipsePoints = (c: Pt, r: readonly [number, number]): Pt[] =>
  Array.from({ length: ELLIPSE_SAMPLES }, (_, i) => ({
    x: c.x + r[0] * Math.cos((2 * Math.PI * i) / ELLIPSE_SAMPLES),
    y: c.y + r[1] * Math.sin((2 * Math.PI * i) / ELLIPSE_SAMPLES),
  }));

/** O(1) A band's ends in box units after the joints they ride on. */
export function bandEnds(piece: Piece, pose: Pose): readonly [Pt, Pt] {
  const from = apply(matrixOf(pose, piece.fromJoint ?? piece.joint), piece.from ?? { x: 0, y: 0 });
  const to = apply(matrixOf(pose, piece.toJoint ?? piece.joint), piece.to ?? { x: 0, y: 0 });
  return [from, to];
}

/** O(V) The posed band in box units. */
export const posedBand = (piece: Piece, pose: Pose): Band => {
  const [a, b] = bandEnds(piece, pose);
  return band(a, b, piece.rest);
};

/** O(V) The piece's outline, posed, as box-unit samples (for anchors, frames and flows). */
export function posedSamples(piece: Piece, pose: Pose): Pt[] {
  if (piece.shape === "band") return [...posedBand(piece, pose).poly];
  const m = matrixOf(pose, piece.joint);
  const contour = contourOf(piece);
  const raw =
    isPlainEllipse(piece) && piece.center && piece.radii
      ? ellipsePoints(piece.center, piece.radii)
      : contour
        ? contourSamples(contour)
        : [];
  return raw.map((p) => apply(m, p));
}

/** O(V) Where a callout's leader lands on the posed piece, in box units. */
export function anchorOf(piece: Piece, pose: Pose): Pt {
  const samples = posedSamples(piece, pose);
  return piece.shape === "tube" || piece.shape === "band"
    ? pointAlong(samples, 0.5).p
    : centroid(samples);
}

const fillAttrs = (prefix: string, paint: Paint | undefined): Record<string, string | number> =>
  paint === undefined
    ? { fill: "none", stroke: TEXT_MUTED, "stroke-width": 1, "stroke-dasharray": GHOST_DASH }
    : {
        fill: `url(#${gradientId(prefix, paint)})`,
        stroke: stopColor(paint, "edge"),
        "stroke-width": 1.2,
        "stroke-linejoin": "round",
        filter: `url(#${shadowId(prefix)})`,
        ...(paint === "glass" ? { "fill-opacity": 0.6 } : {}),
      };

/** O(V) A solid outline or ellipse in pixels, before its joint transform. */
function solid(piece: Piece, frame: Frame, attrs: Record<string, string | number>): VNode {
  if (isPlainEllipse(piece) && piece.center && piece.radii) {
    const c = toPx(frame, piece.center);
    return h("ellipse", {
      cx: c.x,
      cy: c.y,
      rx: piece.radii[0] * frame.scale,
      ry: piece.radii[1] * frame.scale,
      ...attrs,
    });
  }
  const contour = contourOf(piece);
  return h("path", {
    d: contour ? contourPath(contour, (p) => toPx(frame, p), frame.scale) : "",
    ...attrs,
  });
}

const ghostLine = (d: string): VNode =>
  h("path", {
    d,
    fill: "none",
    stroke: TEXT_MUTED,
    "stroke-width": 1,
    "stroke-dasharray": GHOST_DASH,
  });

/** O(V) A channel: a darker edge stroke under a body stroke, or one dashed line for a ghost. */
function stroked(d: string, width: number, paint: Paint | undefined): VNode[] {
  if (paint === undefined) return [ghostLine(d)];
  const line = { d, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" } as const;
  return [
    h("path", { ...line, stroke: stopColor(paint, "edge"), "stroke-width": width + 1.6 }),
    h("path", { ...line, stroke: stopColor(paint, "mid"), "stroke-width": width }),
  ];
}

/** O(V) A strap (ligament, tendon, belt): a solid rounded body over a faint edge, a light fibre running down its middle. */
function strap(d: string, width: number, paint: Paint | undefined): VNode[] {
  if (paint === undefined) return [ghostLine(d)];
  const line = { d, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" } as const;
  return [
    h("path", {
      ...line,
      stroke: stopColor(paint, "edge"),
      "stroke-width": width + 1.2,
      "stroke-opacity": 0.6,
    }),
    h("path", { ...line, stroke: stopColor(paint, "lo"), "stroke-width": width }),
    h("path", {
      ...line,
      stroke: "#ffffff",
      "stroke-opacity": 0.5,
      "stroke-width": Math.max(0.6, width * 0.2),
    }),
  ];
}

/** O(1) A band stretched past its rest length thins like a pulled strap; slack or unmeasured bands keep their width. */
export function stretchedWidth(width: number, gap: number, rest: number | undefined): number {
  if (rest === undefined || gap <= rest || gap === 0) return width;
  return width * Math.max(MIN_STRETCH, Math.sqrt(rest / gap));
}

/** O(V) A posed band in pixels; a `taut` expression decides its tone, else the distance between its ends. */
function bandMarks(
  piece: Piece,
  paint: Paint | undefined,
  o: DrawOptions,
  taut: boolean | undefined,
): VNode[] {
  const [a, b] = bandEnds(piece, o.pose).map((p) => toPx(o.frame, p)) as [Pt, Pt];
  const rest = piece.rest === undefined ? undefined : piece.rest * o.frame.scale;
  const posed = band(a, b, rest);
  const width = stretchedWidth(piece.width * o.frame.scale, Math.hypot(b.x - a.x, b.y - a.y), rest);
  const tense = paint !== undefined && (taut ?? posed.taut);
  return strap(posed.d, width, tense ? tautPaint(piece, paint) : paint);
}

/** O(V) The marks of one piece in pixels, untransformed (bands are already posed). */
function marks(piece: Piece, paint: Paint | undefined, o: DrawOptions, taut?: boolean): VNode[] {
  const width = piece.width * o.frame.scale;
  const contour = contourOf(piece);
  if (piece.shape === "tube" && contour)
    return stroked(
      contourPath(contour, (p) => toPx(o.frame, p), o.frame.scale),
      width,
      paint,
    );
  if (piece.shape === "band") return bandMarks(piece, paint, o, taut);
  return [solid(piece, o.frame, fillAttrs(o.prefix, paint))];
}

function groupStyle(m: Matrix, motion: boolean, dim: boolean): string {
  const parts = [
    isIdentity(m) ? "" : `transform:${cssMatrix(m)}`,
    motion ? "transition:transform 420ms ease-out, opacity 300ms ease-out" : "",
    dim ? `opacity:${String(DIM_OPACITY)}` : "",
  ];
  return parts.filter((p) => p !== "").join(";");
}

/** O(V) One piece: its marks wrapped in a group that carries its joint motion and stage dimming. */
export function drawPiece(piece: Piece, state: PieceState, o: DrawOptions): VNode {
  const m =
    piece.shape === "band"
      ? ([1, 0, 0, 1, 0, 0] as const)
      : inPixels(o.frame, matrixOf(o.pose, piece.joint));
  const style = groupStyle(m, o.motion, state.dim);
  return h(
    "g",
    {
      "data-key": `${o.prefix}-${piece.id}`,
      "data-piece": piece.id,
      "data-label": piece.label,
      ...(state.lit ? { "data-lit": "true" } : {}),
      ...(style === "" ? {} : { style }),
    },
    marks(piece, paintOf(piece, state), o, state.taut),
  );
}

/** O(V) The dashed accent frame around the lit piece, in pixels. */
export function litFrame(piece: Piece, o: DrawOptions): VNode {
  const b = boundsOf(posedSamples(piece, o.pose).map((p) => toPx(o.frame, p)));
  const pad = 8;
  return h("rect", {
    "data-key": `${o.prefix}-lit`,
    x: b.x - pad,
    y: b.y - pad,
    width: b.w + 2 * pad,
    height: b.h + 2 * pad,
    rx: 7,
    fill: "none",
    stroke: color("accent"),
    "stroke-width": 1.5,
    "stroke-dasharray": "6 4",
  });
}
