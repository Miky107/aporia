import { asString, type Props } from "../../props/read.js";
import { apply, type Bounds, type Pt } from "../assembly/geometry.js";
import { placeAssembly } from "../assembly/draw.js";
import { modelOf } from "../assembly/index.js";
import { codeBoxOf } from "../code/place.js";
import { placeIllustration, pointOf, type Side } from "../illustration/place.js";
import type { Box } from "../shared/boxes.js";
import { flattenObjects } from "../space3d/degrade.js";
import { rowBoxOf } from "../table/geometry.js";
import type { RenderCtx } from "../types.js";
import { hostOf, STRUCTURE_TYPES } from "./column.js";
import { COLUMN_GAP, rightGutter } from "./items.js";
import { plotGutter, plotOf } from "./plot.js";
import { axisMarkOf, plotAnchor } from "./plot-anchor.js";
import { structureLanding } from "./structure.js";

/** Where one callout lands in its target. */
export interface Spot {
  /** End of the leader; undefined draws a free badge (the whole primitive, an object a host draws, a missing piece). */
  readonly anchor: Pt | undefined;
  readonly side: Side | "below";
  /** The target primitive and piece exist (a space3d object counts as found: its host draws it). */
  readonly found: boolean;
  /** The piece is hidden at the params. */
  readonly dim: boolean;
}

/** The columns beside one target primitive and where each of its pieces lands. */
export interface Landing {
  readonly left: Bounds;
  readonly right: Bounds;
  /** A band under the target (a wide graph): absent for every other landing. */
  readonly below?: Bounds;
  /** Drawn boxes leaders go around (a structure's nodes); absent for the other landings. */
  readonly obstacles?: readonly Box[];
  /** Where `piece` of the primitive `owner` lands; `owner` matters only where several primitives share one landing (a plot). */
  at(piece: string, owner?: string): Spot;
}

/** Space kept above and below a block's callout column. */
const MARGIN = 12;
const NO_COLUMN: Bounds = { x: 0, y: 0, w: 0, h: 0 };

const rightMiddle = (box: Box | undefined): Pt | undefined =>
  box && { x: box.x + box.w, y: box.y + box.h / 2 };

/** O(1) The column of a right gutter `gutter` pixels wide, gap included. */
function columnOf(gutter: number, ctx: RenderCtx): Bounds {
  return {
    x: ctx.width - gutter + COLUMN_GAP,
    y: MARGIN,
    w: Math.max(gutter - COLUMN_GAP, 0),
    h: Math.max(ctx.height - 2 * MARGIN, 0),
  };
}

/** O(primitives x callouts) The column a block left free on its right for its callouts. */
const gutterColumn = (owner: string, ctx: RenderCtx): Bounds =>
  columnOf(rightGutter(owner, ctx), ctx);

/** O(parts + callouts x subtree) Columns on both sides of the drawing; leaders land on anchors, parts and links. */
function illustrationLanding(props: Props, ctx: RenderCtx): Landing {
  const placed = placeIllustration(props, ctx);
  const { rig, view } = placed;
  return {
    left: placed.left,
    right: placed.right,
    at: (piece) => {
      const point = pointOf(rig, piece, view);
      const hidden =
        rig.pose.get(piece)?.shown === false ||
        rig.links.find((l) => l.id === piece)?.shown === false;
      return {
        anchor: point && piece !== "" ? apply(placed.fit, point) : undefined,
        side: placed.sides.get(piece) ?? "right",
        found: point !== undefined,
        dim: hidden,
      };
    },
  };
}

/** O(P*V + J + C) The assembly's own columns, shared with its callouts; leaders land on each piece's anchor. */
function assemblyLanding(props: Props, ctx: RenderCtx): Landing {
  const a = modelOf(props, ctx);
  const { s, frame, sideAt } = placeAssembly(a, ctx);
  return {
    left: frame.left,
    right: frame.right,
    at: (piece) => {
      const anchor = s.anchors.get(piece);
      const state = s.states.get(piece);
      return {
        anchor: anchor && apply(frame.fit, anchor),
        side: sideAt(piece),
        found: piece === "" || anchor !== undefined,
        dim: state?.dim ?? false,
      };
    },
  };
}

/** O(1) A block with a right column: leaders land on the right edge of the box `boxOf` finds for a piece. */
function blockLanding(
  owner: string,
  ctx: RenderCtx,
  boxOf: (piece: string) => Box | undefined,
): Landing {
  return {
    left: NO_COLUMN,
    right: gutterColumn(owner, ctx),
    at: (piece) => {
      const anchor = piece === "" ? undefined : rightMiddle(boxOf(piece));
      return { anchor, side: "right", found: piece === "" || anchor !== undefined, dim: false };
    },
  };
}

/**
 * O(objects) The pieces of a target without points here that a callout may name: a space3d's objects, which its host
 * draws. A sandbox declares none (its code draws what it likes), so it is named whole (SCENES.md §3.3, §5), as core does.
 */
function namedPieces(props: Props | undefined): ReadonlySet<string> {
  if (props?.["type"] !== "space3d") return new Set();
  return new Set(flattenObjects(props["objects"]).map((o) => asString(o["id"], "")));
}

/** O(objects) Free badges in the target's right column; found when the primitive exists and the piece is named. */
function freeLanding(owner: string, ctx: RenderCtx, props: Props | undefined): Landing {
  const pieces = namedPieces(props);
  const knows = (piece: string): boolean =>
    props !== undefined && (piece === "" || pieces.has(piece));
  return {
    left: NO_COLUMN,
    right: gutterColumn(owner, ctx),
    at: (piece) => ({ anchor: undefined, side: "right", found: knows(piece), dim: false }),
  };
}

/**
 * O(primitives + callouts) The column the frame `frameId` left beside its plot (`plotGutter`), shared by the frame and
 * every mark on it. Leaders land on an axis mark of the frame (`x=2`) or on a point, segment or vector named whole; any
 * other mark gets a free badge.
 */
function plotLanding(frameId: string, ctx: RenderCtx): Landing {
  const frame = ctx.primitives.find((p) => p["id"] === frameId);
  return {
    left: NO_COLUMN,
    right: columnOf(plotGutter(frame, ctx.primitives, ctx.width, ctx.height), ctx),
    at: (piece, owner = frameId) => {
      const props = ctx.primitives.find((p) => p["id"] === owner);
      const onAxis = owner === frameId && axisMarkOf(piece) !== undefined;
      const anchor = plotAnchor(props, piece, ctx);
      return {
        anchor,
        side: "right",
        found: piece === "" || onAxis || (anchor !== undefined && props?.["type"] === "bar"),
        dim: false,
      };
    },
  };
}

/**
 * O(primitives) The key callouts are laid out under: the frame for a plot and the marks on it (one column), the
 * text-frame for the annotated-texts on it, else `owner`.
 */
export const landingKey = (owner: string, ctx: Pick<RenderCtx, "primitives">): string =>
  plotOf(owner, ctx.primitives) ?? hostOf(owner, ctx);

/** O(members render) Leaders to the drawn nodes, states, events, claims, regions or spans of a structure. */
function drawnLanding(host: string, ctx: RenderCtx): Landing {
  const landing = structureLanding(host, ctx);
  const side = landing.below ? "below" : "right";
  return {
    left: NO_COLUMN,
    right: landing.right,
    ...(landing.below ? { below: landing.below } : {}),
    obstacles: landing.obstacles,
    at: (piece) => {
      const drawn = piece === "" ? undefined : landing.at(piece);
      return {
        anchor: drawn?.anchor,
        side,
        found: piece === "" || drawn !== undefined,
        dim: drawn?.dim ?? false,
      };
    },
  };
}

/**
 * O(target layout) How callouts land in the primitive `owner` of the same region: the column its frame leaves beside a
 * plot, an illustration's own columns, the column a code block, table or structure keeps on its right, or free badges
 * beside an external engine or any other primitive.
 */
export function landingOf(owner: string, ctx: RenderCtx): Landing {
  const props = ctx.primitives.find((p) => p["id"] === owner);
  if (!props) return freeLanding(owner, ctx, undefined);
  const plot = plotOf(owner, ctx.primitives);
  if (plot !== undefined) return plotLanding(plot, ctx);
  if (STRUCTURE_TYPES.has(asString(props["type"], ""))) return drawnLanding(owner, ctx);
  switch (props["type"]) {
    case "illustration":
      return illustrationLanding(props, ctx);
    case "assembly":
      return assemblyLanding(props, ctx);
    case "code":
      return blockLanding(owner, ctx, (piece) => codeBoxOf(props, piece, ctx));
    case "table":
      return blockLanding(owner, ctx, (piece) => rowBoxOf(props, piece, ctx));
    default:
      return freeLanding(owner, ctx, props);
  }
}
