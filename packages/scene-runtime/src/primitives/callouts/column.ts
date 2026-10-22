import { asString, type Props } from "../../props/read.js";
import type { RenderCtx } from "../types.js";
import { BAND_MIN_SLOT, bandNeed } from "../assembly/callout-band.js";
import { fitsLeftToRight, isWide } from "../graph-nodes/placement.js";
import { calloutsAt, gutterFor } from "./items.js";

/**
 * Self-framed structures whose callouts land on their drawn pieces (nodes, states, events, claims, regions, spans), in a
 * column the structure leaves free on its right.
 */
export const STRUCTURE_TYPES: ReadonlySet<string> = new Set([
  "graph-nodes",
  "tree",
  "state-machine",
  "timeline",
  "argument-map",
  "parts-map",
  "annotated-text",
  "text-frame",
]);

type Scene = Pick<RenderCtx, "primitives">;

/** O(primitives) The primitive whose column a callout at `owner` uses: an annotated-text shares its text-frame's. */
export function hostOf(owner: string, ctx: Scene): string {
  const props = ctx.primitives.find((p) => p["id"] === owner);
  const on = props?.["on"];
  return props?.["type"] === "annotated-text" && typeof on === "string" ? on : owner;
}

/** O(primitives) The primitives drawn in the host's place: the host and every annotated-text on it. */
export const membersOf = (host: string, ctx: Scene): Props[] =>
  ctx.primitives.filter(
    (p) => p["id"] === host || (p["type"] === "annotated-text" && p["on"] === host),
  );

/** O(primitives x callouts) Pixels the host leaves on its right for the callouts at it or its members, gap included. */
export function hostGutter(
  host: string,
  ctx: Pick<RenderCtx, "primitives" | "width"> & { readonly height?: number },
): number {
  const items = membersOf(host, ctx).flatMap((m) =>
    calloutsAt(ctx.primitives, asString(m["id"], "")),
  );
  return gutterFor(items, ctx.width, ctx.height);
}

/** Structures whose callouts may sit in a band under them, when the canvas is wide and the structure runs left to right. */
const BAND_TYPES: ReadonlySet<unknown> = new Set(["graph-nodes"]);

/**
 * O(primitives x callouts + layout) Pixels a band under the host keeps for its callouts; 0 when they go in the column on
 * its right. A band is used on a wide canvas, for a graph that fits left to right above it, with a slot of at least
 * BAND_MIN_SLOT for each callout: the side with the most room.
 */
export function hostBand(
  host: string,
  ctx: Pick<RenderCtx, "primitives" | "width" | "height">,
): number {
  const props = ctx.primitives.find((p) => p["id"] === host);
  if (!props || !BAND_TYPES.has(props["type"]) || !isWide(ctx.width, ctx.height)) return 0;
  const items = calloutsAt(ctx.primitives, host);
  const slot = (ctx.width - 24) / Math.max(items.length, 1);
  if (items.length === 0 || slot < BAND_MIN_SLOT) return 0;
  const band = bandNeed(items, slot);
  return fitsLeftToRight(props, ctx.width, ctx.height - band) ? band : 0;
}

/** O(primitives x callouts) The context a structure paints with: narrowed by the column or band its callouts take, if any. */
export function structureCtx(props: Props, ctx: RenderCtx): RenderCtx {
  const host = hostOf(asString(props["id"], ""), ctx);
  const band = hostBand(host, ctx);
  if (band > 0) return { ...ctx, height: ctx.height - band };
  const gutter = hostGutter(host, ctx);
  return gutter === 0 ? ctx : { ...ctx, width: ctx.width - gutter };
}

/** O(primitives x callouts) Whether some callout names a piece inside the primitive `id` (not the primitive whole). */
export const pointedInto = (id: string, ctx: Scene): boolean =>
  calloutsAt(ctx.primitives, id).some((item) => item.piece !== "");
