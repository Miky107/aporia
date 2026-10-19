import { fallbackFor } from "./degrade/index.js";
import type { Derived, PrimitiveDef, RenderCtx, RendererMap } from "./primitives/types.js";
import { renderAnnotations } from "./annotations/index.js";
import { asString, RenderError, type Props } from "./props/read.js";
import type { VNode } from "./vdom/index.js";

/** Hint for assistive tech: a readout whose text changes while the learner moves the control. */
export interface LiveRegion {
  readonly id: string;
  readonly politeness: "polite";
  readonly text: string;
}

export interface Painted {
  readonly nodes: VNode[];
  /** Sentences in scene order; joined they are the figure's alt text. */
  readonly sentences: string[];
  readonly derived: Record<string, Derived>;
  readonly live: LiveRegion[];
  /** `id: from -> to` for every primitive that fell back to its `degradesTo` target. */
  readonly replaced: string[];
}

interface Piece {
  readonly nodes: VNode[];
  readonly sentence: string;
  readonly live: LiveRegion | undefined;
  readonly replaced: string | undefined;
}

function paintWith(def: PrimitiveDef, props: Props, ctx: RenderCtx): Omit<Piece, "replaced"> {
  const id = asString(props["id"], "");
  const derived = def.derive(props, ctx);
  ctx.derived.set(id, derived);
  const nodes = def.render(props, ctx);
  const sentence = def.describe(props, derived, ctx);
  return { nodes, sentence, live: def.live ? { id, politeness: "polite", text: sentence } : undefined };
}

function paintOne(props: Props, ctx: RenderCtx, renderers: RendererMap): Piece {
  const type = asString(props["type"], "");
  const def = Object.hasOwn(renderers, type) ? renderers[type] : undefined;
  if (!def) throw new RenderError(`no renderer for primitive type ${type}`);
  try {
    return { ...paintWith(def, props, ctx), replaced: undefined };
  } catch (error) {
    const fallback = fallbackFor(props, ctx.primitives, renderers);
    if (!fallback) throw error;
    const id = asString(props["id"], "");
    const kept = ctx.derived.get(id);
    const piece = paintWith(fallback.def, fallback.props, ctx);
    // Values the original already derived stay available to dependents (e.g. a readout of `r.value`).
    ctx.derived.set(id, { ...ctx.derived.get(id), ...kept });
    return { ...piece, replaced: `${id}: ${type} -> ${fallback.to}` };
  }
}

const phaseOf = (props: Props, renderers: RendererMap): number => renderers[asString(props["type"], "")]?.phase ?? 0;

/** Derives, renders and describes every primitive in phase order, then lays annotations on top. */
export function paintPrimitives(
  ctx: RenderCtx,
  renderers: RendererMap,
  annotations: readonly unknown[] | undefined,
): Painted {
  const order = ctx.primitives
    .map((props, index) => ({ props, index }))
    .toSorted((a, b) => phaseOf(a.props, renderers) - phaseOf(b.props, renderers) || a.index - b.index);
  const pieces = order.map(({ props, index }) => ({ index, piece: paintOne(props, ctx, renderers) }));
  const bySceneOrder = pieces.toSorted((a, b) => a.index - b.index).map((p) => p.piece);
  return {
    nodes: [...pieces.flatMap((p) => p.piece.nodes), ...renderAnnotations(annotations, ctx)],
    sentences: bySceneOrder.map((p) => p.sentence).filter((s) => s !== ""),
    derived: Object.fromEntries(ctx.derived),
    live: bySceneOrder.flatMap((p) => (p.live ? [p.live] : [])),
    replaced: bySceneOrder.flatMap((p) => (p.replaced ? [p.replaced] : [])),
  };
}
