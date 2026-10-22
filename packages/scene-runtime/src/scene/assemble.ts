import { NONE } from "../degrade/index.js";
import type { Graph } from "../graph/index.js";
import { publicDerived, type Piece } from "../paint.js";
import type { RenderCtx } from "../primitives/types.js";
import { asString } from "../props/read.js";
import type { Props } from "../props/read.js";
import { h, type VNode } from "../vdom/index.js";
import { ROOT_OWNER, type AnnotationNodes } from "./annotate.js";
import type { FrameSet } from "./frames.js";
import { finish } from "./ladder.js";
import type { RenderResult, Settings } from "./settings.js";

export interface Assembly {
  readonly graph: Graph;
  readonly pieces: readonly Piece[];
  readonly props: readonly Props[];
  readonly frames: FrameSet;
  readonly annotations: AnnotationNodes;
  readonly ctx: RenderCtx;
  readonly settings: Settings;
  /** Nodes drawn over the whole canvas after every region (the model's chips). */
  readonly overlay?: readonly VNode[];
}

/** Figure nodes: in painting order, grouped under one translated `<g>` per region when there is a layout. O(nodes). */
function regionsOf({ graph, pieces, frames, annotations }: Assembly): VNode[] {
  const ordered = graph.order.filter((index) => index < pieces.length);
  const nodesOf = (owner: string | undefined): VNode[] =>
    ordered
      .filter((index) => owner === ROOT_OWNER || frames.ownerOf(index) === owner)
      .flatMap((index) => pieces[index]?.nodes ?? []);
  if (frames.regions.length === 0)
    return [...nodesOf(ROOT_OWNER), ...(annotations.get(ROOT_OWNER) ?? [])];
  return frames.regions.map((region) =>
    h("g", { "data-key": `region:${region.id}`, transform: region.transform }, [
      ...nodesOf(region.id),
      ...(annotations.get(region.id) ?? []),
    ]),
  );
}

/** Figure nodes, then the overlay drawn over the whole canvas. O(nodes). */
const bodyOf = (a: Assembly): VNode[] => [...regionsOf(a), ...(a.overlay ?? [])];

const present = <T>(items: readonly (T | undefined)[]): T[] =>
  items.filter((item): item is T => item !== undefined);

/** Result of one paint from the pieces of every primitive. O(primitives + nodes). */
export function assemble(a: Assembly): RenderResult {
  const { pieces, props, ctx, settings } = a;
  const withheld = new Set(
    props.flatMap((p, i) => (pieces[i]?.withheld ? [asString(p["id"], "")] : [])),
  );
  const replaced = present(pieces.map((p) => p.replaced));
  const painted = {
    nodes: bodyOf(a),
    sentences: pieces.map((p) => p.sentence).filter((s) => s !== ""),
    derived: publicDerived(ctx, withheld),
    live: present(pieces.map((p) => p.live)),
    replaced,
  };
  const reasons = pieces.flatMap((p) =>
    p.replaced ? [`${p.replaced}: ${p.failure ?? "primitive could not be drawn"}`] : [],
  );
  const degradation =
    replaced.length === 0 ? NONE : { rung: "primitive" as const, reasons, replaced };
  return finish(painted, settings, degradation);
}
