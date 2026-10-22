import { asString, type Props } from "../../props/read.js";
import type { VNode } from "../../vdom/index.js";
import { annotatedText } from "../annotated-text/index.js";
import { argumentMap } from "../argument-map/index.js";
import type { Bounds } from "../assembly/geometry.js";
import { graphNodes } from "../graph-nodes/index.js";
import { partsMap } from "../parts-map/index.js";
import { stateMachine } from "../state-machine/index.js";
import { textFrame } from "../text-frame/index.js";
import { timeline } from "../timeline/index.js";
import { tree } from "../tree/index.js";
import type { PrimitiveDef, RenderCtx } from "../types.js";
import { hostBand, hostGutter, membersOf } from "./column.js";
import { bodyBoxes, drawnPiece } from "./drawn.js";
import type { Box } from "../shared/boxes.js";
import { COLUMN_GAP } from "./items.js";

/** The structures a callout can point into, by type; each paints narrowed by its callout column (`structureCtx`). */
const STRUCTURES: Readonly<Record<string, PrimitiveDef>> = {
  "graph-nodes": graphNodes,
  tree,
  "state-machine": stateMachine,
  timeline,
  "argument-map": argumentMap,
  "parts-map": partsMap,
  "annotated-text": annotatedText,
  "text-frame": textFrame,
};

/** Space kept above and below the column. */
const MARGIN = 12;

/** O(member render) One member painted as the scene paints it; nothing when it cannot be drawn (it degrades instead). */
function paintedOf(props: Props, ctx: RenderCtx): VNode[] {
  const def = STRUCTURES[asString(props["type"], "")];
  try {
    return def ? def.render(props, ctx) : [];
  } catch {
    return [];
  }
}

/** The column beside a structure and where each of its pieces lands. */
export interface StructureLanding {
  readonly right: Bounds;
  /** The band under a wide structure, when its callouts go there (`hostBand`); else undefined. */
  readonly below: Bounds | undefined;
  /** Where the piece is drawn; undefined when it is not (missing, folded, hidden or out of range). */
  readonly at: (piece: string) => ReturnType<typeof drawnPiece>;
  /** The drawn node bodies, which the leaders go around. */
  readonly obstacles: readonly Box[];
}

/**
 * O(members render) The column the host `host` (a structure, or a text-frame with its annotated-texts) leaves on its
 * right, and where its drawn pieces sit. Members are painted once per canvas size and reused for every callout.
 */
export function structureLanding(host: string, ctx: RenderCtx): StructureLanding {
  const band = hostBand(host, ctx);
  const gutter = band > 0 ? 0 : hostGutter(host, ctx);
  const drawn = ctx.memo(`callout-pieces:${host}:${String(ctx.width)}x${String(ctx.height)}`, () =>
    membersOf(host, ctx).flatMap((m) => paintedOf(m, ctx)),
  );
  return {
    right: {
      x: ctx.width - gutter + COLUMN_GAP,
      y: MARGIN,
      w: Math.max(gutter - COLUMN_GAP, 0),
      h: Math.max(ctx.height - 2 * MARGIN, 0),
    },
    below:
      band > 0
        ? { x: MARGIN, y: ctx.height - band, w: Math.max(ctx.width - 2 * MARGIN, 0), h: band }
        : undefined,
    at: (piece) => drawnPiece(drawn, piece, band > 0 ? "bottom" : "right"),
    obstacles: bodyBoxes(drawn),
  };
}
