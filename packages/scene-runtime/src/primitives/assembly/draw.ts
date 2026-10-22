import type { VNode } from "../../vdom/index.js";
import { monoText } from "../shared/text.js";
import { TEXT_MUTED } from "../shared/tones.js";
import type { RenderCtx } from "../types.js";
import { calloutsAt, needOf } from "../callouts/items.js";
import { columnNeed, drawCallouts, type CalloutItem } from "./callouts.js";
import { drawFlow } from "./flows.js";
import { drawForces, forceReach } from "./forces.js";
import type { Pt } from "./geometry.js";
import { holds, solvePose, type Pose } from "./kinematics.js";
import { frameFor, sideOf, toPx, type Frame } from "./layout.js";
import { materialDefs, type Paint } from "./materials.js";
import type { Assembly, Callout, Flow, Piece } from "./model.js";
import {
  anchorOf,
  drawPiece,
  litFrame,
  paintOf,
  posedBand,
  tautPaint,
  posedSamples,
  type DrawOptions,
  type PieceState,
} from "./pieces.js";

interface Solved {
  readonly pose: Pose;
  readonly states: ReadonlyMap<string, PieceState>;
  readonly anchors: ReadonlyMap<string, Pt>;
}

/** O(1) Lit at its own stage, dimmed before it is reached; no step means every piece shows plainly. */
function stateOf(piece: Piece, step: number | undefined, ctx: RenderCtx): PieceState {
  const staged = step !== undefined && piece.stage !== undefined;
  const taut =
    piece.shape === "band" && piece.taut !== undefined
      ? holds(piece.taut, ctx, `band ${piece.id} taut`)
      : undefined;
  return {
    lit: staged && piece.stage === step,
    dim: staged && (piece.stage ?? 0) > step,
    active: holds(piece.active, ctx, `piece ${piece.id} active`),
    taut,
  };
}

/** O(P*V + J) Joint pose, per-piece state and callout anchors (box units) for the current params. */
export function solve(a: Assembly, ctx: RenderCtx): Solved {
  const pose = solvePose(a, ctx);
  return {
    pose,
    states: new Map(a.pieces.map((p) => [p.id, stateOf(p, a.step, ctx)] as const)),
    anchors: new Map(a.pieces.map((p) => [p.id, anchorOf(p, pose)] as const)),
  };
}

/** O(V) The first variant whose condition holds (a state worth reading out), else the callout's own text, else the piece label. */
function textOf(
  c: Callout,
  piece: Piece | undefined,
  ctx: RenderCtx,
): { readonly text: string; readonly readout: boolean } {
  const variant = c.variants.find((v) => holds(v.when, ctx, `callout ${c.target} variant`));
  return {
    text: variant?.text ?? c.text ?? piece?.label ?? c.target,
    readout: variant !== undefined,
  };
}

/** O(P) Every paint a gradient is needed for. */
function paintsUsed(a: Assembly, s: Solved): Set<Paint> {
  const paints = new Set<Paint>();
  for (const p of a.pieces) {
    const paint = paintOf(p, s.states.get(p.id) ?? { lit: false, dim: false, active: false });
    if (paint === undefined) continue;
    paints.add(paint);
    if (p.shape === "band" && (s.states.get(p.id)?.taut ?? posedBand(p, s.pose).taut))
      paints.add(tautPaint(p, paint));
  }
  return paints;
}

function calloutItems(a: Assembly, s: Solved, ctx: RenderCtx): Omit<CalloutItem, "anchor">[] {
  const xs = [...s.anchors.values()].map((p) => p.x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const sides = sideOf(a.callouts, (c) => s.anchors.get(c.target)?.x ?? middle, middle);
  const items = a.callouts.map((c, i) => {
    const piece = a.pieces.find((p) => p.id === c.target);
    const state = s.states.get(c.target);
    return {
      n: i + 1,
      target: c.target,
      ...textOf(c, piece, ctx),
      side: sides[i] ?? "right",
      hot: Boolean(state?.lit || state?.active),
      dim: Boolean(state?.dim),
    };
  });
  return items;
}

const flowVisible = (f: Flow, step: number | undefined, ctx: RenderCtx): boolean =>
  (step === undefined || f.stage === undefined || f.stage <= step) &&
  (f.active === undefined || holds(f.active, ctx, `flow ${f.along} active`));

function flows(a: Assembly, s: Solved, o: DrawOptions, ctx: RenderCtx): VNode[] {
  return a.flows.flatMap((f, i) => {
    const piece = a.pieces.find((p) => p.id === f.along);
    if (!piece || !flowVisible(f, a.step, ctx) || !shown(a, piece, ctx)) return [];
    const path = posedSamples(piece, s.pose).map((p) => toPx(o.frame, p));
    return [
      drawFlow(
        f,
        piece.shape === "outline" || piece.shape === "ellipse"
          ? [...path, path[0] ?? { x: 0, y: 0 }]
          : path,
        { key: `${o.prefix}-flow-${String(i)}`, motion: o.motion, hot: f.stage === a.step },
      ),
    ];
  });
}

const notes = (a: Assembly, frame: Frame): VNode[] =>
  a.notes.map((n) => {
    const p = toPx(frame, n.at);
    return monoText(
      {
        x: p.x,
        y: p.y,
        "text-anchor": "middle",
        "font-size": 9,
        fill: TEXT_MUTED,
        "letter-spacing": 0.4,
      },
      n.text,
    );
  });

/** O(expr) Whether a piece shows: its `visible` holds (absent, it does) and, for a ghost, the assembly's `showGhost`. */
export function shown(a: Assembly, piece: Piece, ctx: RenderCtx): boolean {
  const on = (v: unknown, what: string): boolean => v === undefined || holds(v, ctx, what);
  return (
    on(piece.visible, `piece ${piece.id} visible`) &&
    (piece.material !== "ghost" || on(a.showGhost, "showGhost"))
  );
}

/** The solved pose, the assembly's own callouts and the frame that holds them with every outside callout at its pieces. */
export interface PlacedAssembly {
  readonly s: Solved;
  readonly items: readonly Omit<CalloutItem, "anchor">[];
  readonly frame: Frame;
  /** The column of an outside callout at a piece: the side its piece is on. */
  readonly sideAt: (piece: string) => "left" | "right";
}

/** O(P*V + J + C) Pose, own callouts and frame; the columns are as wide as every text a callout here may show asks. */
export function placeAssembly(a: Assembly, ctx: RenderCtx): PlacedAssembly {
  const s = solve(a, ctx);
  const items = calloutItems(a, s, ctx);
  const xs = [...s.anchors.values()].map((p) => p.x);
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
  const sideAt = (piece: string): "left" | "right" =>
    (s.anchors.get(piece)?.x ?? middle) < middle ? "left" : "right";
  const outside = calloutsAt(ctx.primitives, a.id);
  // Every text a callout can show counts, so a variant swapping in never resizes the figure.
  const need = (side: "left" | "right"): number => {
    const own = items.flatMap((it, i) =>
      it.side === side ? [it.text, ...(a.callouts[i]?.variants.map((v) => v.text) ?? [])] : [],
    );
    const theirs = outside.filter((ref) => sideAt(ref.piece) === side);
    return Math.max(columnNeed(own), needOf(theirs));
  };
  const frame = frameFor(a, ctx.width, ctx.height, {
    left: need("left"),
    right: need("right"),
    extra: forceReach(a, ctx),
  });
  return { s, items, frame, sideAt };
}

/** O(P*V + C log C + F) The whole assembly in pixels: shaded pieces, lit frame, flows, force arrows, notes and callouts. */
export function drawAssembly(a: Assembly, ctx: RenderCtx, prefix: string): VNode[] {
  const { s, items, frame } = placeAssembly(a, ctx);
  const o: DrawOptions = { prefix, frame, pose: s.pose, motion: !ctx.reducedMotion };
  const visible = a.pieces.filter((p) => shown(a, p, ctx));
  const hidden = new Set(a.pieces.filter((p) => !visible.includes(p)).map((p) => p.id));
  const pieces = visible.map((p) =>
    drawPiece(p, s.states.get(p.id) ?? { lit: false, dim: false, active: false }, o),
  );
  const lit = visible.filter((p) => s.states.get(p.id)?.lit).map((p) => litFrame(p, o));
  const placed: CalloutItem[] = items
    .map((it, i) => ({
      ...it,
      anchor: toPx(frame, s.anchors.get(a.callouts[i]?.target ?? "") ?? { x: 50, y: 50 }),
    }))
    .filter((it) => !hidden.has(it.target));
  return [
    materialDefs(prefix, paintsUsed(a, s)),
    ...pieces,
    ...lit,
    ...flows(a, s, o, ctx),
    ...drawForces(a, ctx, { pose: s.pose, frame, prefix }),
    ...notes(a, frame),
    ...drawCallouts(placed, frame, prefix),
  ];
}
