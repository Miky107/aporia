/** Arrows acting on assembly pieces (forces, velocities, fluxes): length and direction follow the params. */
import { h, type VNode } from "../../vdom/index.js";
import { uiText } from "../shared/text.js";
import { color, SURFACE } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import type { Pt } from "./geometry.js";
import { holds, matrixOf, valueOf, type Pose } from "./kinematics.js";
import { toPx, type Extra, type Frame } from "./layout.js";
import type { Assembly, Force, Piece } from "./model.js";
import { anchorOf } from "./pieces.js";

/** The longest an arrow is drawn, in box units. */
const MAX_REACH = 60;
/** Room an arrow keeps when it says nothing about its longest: a third of the box. */
const DEFAULT_REACH = 30;
/** Box units kept past the tip for the head. */
const TIP_ROOM = 3;
const HEAD = 9;
const STROKE = 2.4;
const FONT = 11;
/** Glyph advance as a share of the font size, as the display gate measures text. */
const ADVANCE = 0.56;
const LABEL_GAP = 6;
const EDGE = 3;

interface Aim {
  readonly base: Pt;
  /** Unit direction in box units (y down). */
  readonly dir: Pt;
}

/** O(V) Where the arrow starts and where it points for the pose: the piece centre plus its turning offset. */
function aim(f: Force, piece: Piece, pose: Pose, ctx: RenderCtx): Aim {
  const m = matrixOf(pose, piece.joint);
  const turn = Math.atan2(m[1], m[0]);
  const c = anchorOf(piece, pose);
  const base = {
    x: c.x + f.offset.x * Math.cos(turn) - f.offset.y * Math.sin(turn),
    y: c.y + f.offset.x * Math.sin(turn) + f.offset.y * Math.cos(turn),
  };
  const rad =
    (valueOf(f.angle, ctx, `force on ${f.at} angle`) * Math.PI) / 180 + (f.relative ? turn : 0);
  return { base, dir: { x: Math.cos(rad), y: Math.sin(rad) } };
}

/** O(1) The arrow length in box units, clamped; negative points it the other way. */
const lengthOf = (f: Force, ctx: RenderCtx): number =>
  Math.min(
    Math.max(valueOf(f.magnitude, ctx, `force on ${f.at} magnitude`), -MAX_REACH),
    MAX_REACH,
  );

/** O(1) Shown from its stage on and while its condition holds. */
const visible = (f: Force, step: number | undefined, ctx: RenderCtx): boolean =>
  (step === undefined || f.stage === undefined || f.stage <= step) &&
  (f.active === undefined || holds(f.active, ctx, `force on ${f.at} active`));

/** O(1) The first variant whose condition holds, else the label. */
const labelOf = (f: Force, ctx: RenderCtx): string | undefined =>
  f.variants.find((v) => holds(v.when, ctx, `force on ${f.at} variant`))?.text ?? f.label;

/** O(1) The reach the frame keeps for an arrow: its declared longest, a literal length, or a third of the box. */
const reachOf = (f: Force): number =>
  Math.min(
    f.max ?? (typeof f.magnitude === "number" ? Math.abs(f.magnitude) : DEFAULT_REACH),
    MAX_REACH,
  ) + TIP_ROOM;

/** O(F*V) Arrow bases and their furthest tips in a pose, so the frame holds every arrow at its longest. */
export function forceReach(a: Assembly, ctx: RenderCtx): Extra {
  return (pose) =>
    a.forces.flatMap((f) => {
      const piece = a.pieces.find((p) => p.id === f.at);
      if (!piece) return [];
      const { base, dir } = aim(f, piece, pose, ctx);
      const r = reachOf(f);
      return [base, { x: base.x + dir.x * r, y: base.y + dir.y * r }];
    });
}

/** O(1) A label beside the tip, kept whole inside the canvas. */
function label(
  text: string,
  tip: Pt,
  dir: Pt,
  canvas: { readonly width: number; readonly height: number },
): VNode {
  const w = text.length * FONT * ADVANCE;
  const ax = tip.x + dir.x * LABEL_GAP;
  const ay = tip.y + dir.y * LABEL_GAP;
  const left = dir.x > 0.35 ? ax : dir.x < -0.35 ? ax - w : ax - w / 2;
  const base = dir.y > 0.35 ? ay + FONT : dir.y < -0.35 ? ay - 2 : ay + FONT * 0.35;
  const x = Math.min(Math.max(left, EDGE), canvas.width - EDGE - w);
  const y = Math.min(Math.max(base, FONT + EDGE), canvas.height - EDGE);
  return uiText(
    {
      x,
      y,
      "font-size": FONT,
      "font-weight": 600,
      stroke: SURFACE,
      "stroke-width": 3,
      "paint-order": "stroke",
    },
    text,
  );
}

/** O(1) Shaft, head and base dot of one arrow in pixels. */
function arrowMarks(from: Pt, tip: Pt, ink: string): VNode[] {
  const len = Math.hypot(tip.x - from.x, tip.y - from.y);
  const u = { x: (tip.x - from.x) / len, y: (tip.y - from.y) / len };
  const head = Math.min(HEAD, len * 0.6);
  const neck = { x: tip.x - u.x * head, y: tip.y - u.y * head };
  const side = { x: -u.y * head * 0.45, y: u.x * head * 0.45 };
  const pts = [
    tip,
    { x: neck.x + side.x, y: neck.y + side.y },
    { x: neck.x - side.x, y: neck.y - side.y },
  ];
  return [
    h("line", {
      x1: from.x,
      y1: from.y,
      x2: neck.x + u.x * head * 0.2,
      y2: neck.y + u.y * head * 0.2,
      stroke: ink,
      "stroke-width": STROKE,
      "stroke-linecap": "round",
    }),
    h("polygon", {
      points: pts.map((p) => `${String(p.x)},${String(p.y)}`).join(" "),
      fill: ink,
      stroke: ink,
      "stroke-width": 0.8,
      "stroke-linejoin": "round",
    }),
    h("circle", { cx: from.x, cy: from.y, r: 2.6, fill: ink, stroke: SURFACE, "stroke-width": 1 }),
  ];
}

interface DrawForces {
  readonly pose: Pose;
  readonly frame: Frame;
  readonly prefix: string;
}

/** O(F*V) Every visible arrow in pixels, each keyed and named by its label so hosts and checks can find it. */
export function drawForces(a: Assembly, ctx: RenderCtx, o: DrawForces): VNode[] {
  return a.forces.flatMap((f, i) => {
    const piece = a.pieces.find((p) => p.id === f.at);
    const length = lengthOf(f, ctx);
    if (!piece || Math.abs(length) < 0.5 || !visible(f, a.step, ctx)) return [];
    const { base, dir } = aim(f, piece, o.pose, ctx);
    const from = toPx(o.frame, base);
    const tip = toPx(o.frame, { x: base.x + dir.x * length, y: base.y + dir.y * length });
    const ink = color(f.tone);
    const text = labelOf(f, ctx);
    const pointing = { x: Math.sign(length) * dir.x, y: Math.sign(length) * dir.y };
    const marks = [
      ...arrowMarks(from, tip, ink),
      ...(text ? [label(text, tip, pointing, ctx)] : []),
    ];
    return [
      h(
        "g",
        {
          "data-key": `${o.prefix}-force-${String(i)}`,
          "data-force": f.at,
          ...(text ? { "data-label": text } : {}),
        },
        marks,
      ),
    ];
  });
}
