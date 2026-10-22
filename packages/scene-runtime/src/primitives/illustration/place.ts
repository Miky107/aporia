import { asString, type Props } from "../../props/read.js";
import { isAnswered } from "../../reveal.js";
import type { Bounds, Matrix, Pt } from "../assembly/geometry.js";
import { calloutsAt, needOf, type CalloutRef } from "../callouts/items.js";
import { resolveValue } from "../shared/value.js";
import type { RenderCtx } from "../types.js";
import type { Reader } from "./geometry.js";
import { partsOf, viewOf, type Part, type View } from "./parts.js";
import { anchorsOf, linksOf, partCentre, poseOf, type LinkLine, type Pose } from "./rig.js";

/** Space kept between the drawing and the region's edge. */
const MARGIN = 12;
/** Share of the width a callout column may take, capped in pixels. */
const GUTTER_SHARE = 0.27;
const GUTTER_MAX = 190;
/** Space between a callout column and the drawing. */
const COLUMN_GAP = 8;
/** Band under the drawing that holds the caption. */
const CAPTION_H = 22;

export type Side = "left" | "right";

/** O(1) per read. Reads a number prop (a number, an expression or a derived reference) at the context's params. */
export const readerOf =
  (ctx: RenderCtx): Reader =>
  (value, fallback) =>
    value === undefined || value === null ? fallback : resolveValue(value, ctx);

/** The rig at one set of params. */
export interface Rig {
  readonly parts: readonly Part[];
  readonly pose: Pose;
  readonly anchors: ReadonlyMap<string, Pt>;
  readonly links: readonly LinkLine[];
  readonly read: Reader;
}

/** O(parts + anchors + links) Parts, pose, anchors and links of the props, every number read with `read`. */
export function rigOf(props: Props, read: Reader, answered: boolean): Rig {
  const parts = partsOf(props);
  const pose = poseOf(parts, read, answered);
  const anchors = anchorsOf(props, pose);
  return { parts, pose, anchors, links: linksOf(props, anchors, read, answered), read };
}

/** O(parts + anchors + links) The rig at the declared params' initial values: the reference pose of the ghost. */
export function initialRig(props: Props, ctx: RenderCtx): Rig {
  const raw = ctx.initialPropsOf(asString(props["id"], "")) ?? props;
  return rigOf(raw, readerOf({ ...ctx, evalExpr: ctx.evalInitial }), true);
}

/** O(size of the subtree) Where a target piece sits in drawing units: an anchor, a part's centre or a link's middle. */
export function pointOf(rig: Rig, piece: string, view: View): Pt | undefined {
  if (piece === "") return { x: view.w / 2, y: view.h / 2 };
  const anchor = rig.anchors.get(piece);
  if (anchor) return anchor;
  const centre = partCentre(piece, rig.pose, rig.read);
  if (centre) return centre;
  const link = rig.links.find((l) => l.id === piece);
  return link && { x: (link.from.x + link.to.x) / 2, y: (link.from.y + link.to.y) / 2 };
}

/** O(C log C) Sides by where the targets sit, balanced so neither side holds more than half plus one. */
function balanced(xs: readonly number[], middle: number): Side[] {
  const sides: Side[] = xs.map((x) => (x < middle ? "left" : "right"));
  const cap = Math.ceil(xs.length / 2) + 1;
  const dist = (i: number): number => Math.abs((xs[i] ?? middle) - middle);
  const order = xs.map((_, i) => i).sort((i, j) => dist(i) - dist(j));
  for (const i of order) {
    const side = sides[i];
    if (side === undefined || sides.filter((s) => s === side).length <= cap) continue;
    sides[i] = side === "left" ? "right" : "left";
  }
  return sides;
}

/** O(C x subtree) The side of each target piece, from where it sits at rest, so columns never swap while params move. */
function sidesAt(refs: readonly CalloutRef[], rest: Rig, view: View): Map<string, Side> {
  const xs = refs.map((r) => pointOf(rest, r.piece, view)?.x ?? view.w);
  const sides = balanced(xs, view.w / 2);
  return new Map(refs.map((r, i) => [r.piece, sides[i] ?? "right"]));
}

/** The drawing fitted into its region beside its callout columns. */
export interface Fit {
  /** Drawing units to pixels: a uniform scale and an offset. */
  readonly fit: Matrix;
  readonly drawing: Bounds;
  /** Callout columns; zero width when a side has none. */
  readonly left: Bounds;
  readonly right: Bounds;
}

/** O(1) The drawing fitted uniformly, centred together with its columns; the caption keeps a band below. */
function fitOf(
  view: View,
  need: Readonly<Record<Side, number>>,
  ctx: RenderCtx,
  caption: boolean,
): Fit {
  const cap = Math.min(ctx.width * GUTTER_SHARE, GUTTER_MAX);
  const lw = Math.min(need.left, cap);
  const rw = Math.min(need.right, cap);
  const gl = lw > 0 ? COLUMN_GAP : 0;
  const gr = rw > 0 ? COLUMN_GAP : 0;
  const areaW = Math.max(ctx.width - 2 * MARGIN - lw - rw - gl - gr, 20);
  const areaH = Math.max(ctx.height - 2 * MARGIN - (caption ? CAPTION_H : 0), 20);
  const scale = Math.min(areaW / view.w, areaH / view.h);
  const w = view.w * scale;
  const h = view.h * scale;
  const x0 = (ctx.width - (lw + gl + w + gr + rw)) / 2;
  const drawing = { x: x0 + lw + gl, y: MARGIN + (areaH - h) / 2, w, h };
  return {
    fit: [scale, 0, 0, scale, drawing.x, drawing.y],
    drawing,
    left: { x: x0, y: MARGIN, w: lw, h: areaH },
    right: { x: drawing.x + w + gr, y: MARGIN, w: rw, h: areaH },
  };
}

/** An illustration placed in its region: the rig at the params, its fit and the side of every callout target. */
export interface PlacedIllustration extends Fit {
  readonly view: View;
  readonly rig: Rig;
  /** Side of the column of each target piece (`""` is the whole drawing). */
  readonly sides: ReadonlyMap<string, Side>;
}

/**
 * O(parts + anchors + links) once per paint: the rig at the initial params, shared by the callout sides and the ghost;
 * undefined when the initial params cannot be read.
 */
export function restRig(props: Props, ctx: RenderCtx): Rig | undefined {
  return ctx.memo(`illustration:${asString(props["id"], "")}:rest`, () => {
    try {
      return initialRig(props, ctx);
    } catch {
      return undefined;
    }
  });
}

/** O(parts + callouts x subtree) Placement of an illustration, computed once per paint and region size. */
export function placeIllustration(props: Props, ctx: RenderCtx): PlacedIllustration {
  const id = asString(props["id"], "");
  return ctx.memo(`illustration:${id}:${String(ctx.width)}x${String(ctx.height)}`, () => {
    const view = viewOf(props);
    const rig = rigOf(props, readerOf(ctx), isAnswered(ctx.revealed));
    const refs = calloutsAt(ctx.primitives, id);
    const sides =
      refs.length === 0 ? new Map<string, Side>() : sidesAt(refs, restRig(props, ctx) ?? rig, view);
    const on = (side: Side): CalloutRef[] => refs.filter((r) => sides.get(r.piece) === side);
    const need = { left: needOf(on("left")), right: needOf(on("right")) };
    const fit = fitOf(view, need, ctx, asString(props["caption"], "") !== "");
    return { ...fit, view, rig, sides };
  });
}
