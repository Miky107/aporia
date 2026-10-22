import { fallbackFor } from "./degrade/index.js";
import { hidingDerived } from "./i18n/locale.js";
import type { Derived, PrimitiveDef, RenderCtx, RendererMap } from "./primitives/types.js";
import { renderAnnotations } from "./annotations/index.js";
import { resolveDynamicProps } from "./props/dynamic.js";
import { asString, RenderError, type Props } from "./props/read.js";
import { isWithheld } from "./reveal.js";
import { h, type VNode } from "./vdom/index.js";

/** Hint for assistive tech: a readout whose text changes while the reader moves the control. */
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

/** Everything one primitive contributes to the figure; clean pieces are reused as they are between updates. */
export interface Piece {
  /** Keyed: a single node carrying `data-key`/`data-id`, or one `<g data-key>` around several. */
  readonly nodes: VNode[];
  readonly sentence: string;
  readonly live: LiveRegion | undefined;
  readonly replaced: string | undefined;
  /** Why the primitive fell back (its render error), when it did. */
  readonly failure?: string;
  /** Derived values the primitive published (kept internally even when withheld). */
  readonly derived: Derived | undefined;
  /** Not yet allowed to appear (`revealAfter`): no nodes, no sentence, no public derived values. */
  readonly withheld: boolean;
}

/** Gives the primitive's output one stable key so the diff can match it across updates. O(nodes). */
function keyed(id: string, nodes: VNode[]): VNode[] {
  const [only] = nodes;
  if (
    nodes.length === 1 &&
    only &&
    (only.attrs["data-key"] !== undefined || only.attrs["data-id"] !== undefined)
  )
    return nodes;
  return nodes.length === 0 ? [] : [h("g", { "data-key": id }, nodes)];
}

interface Painter {
  readonly id: string;
  readonly props: Props;
  readonly ctx: RenderCtx;
}

function paintWith(def: PrimitiveDef, { id, props, ctx }: Painter): Omit<Piece, "replaced"> {
  const derived = def.derive(props, ctx);
  ctx.derived.set(id, derived);
  const withheld = isWithheld(props, ctx.revealed);
  if (withheld) return { nodes: [], sentence: "", live: undefined, derived, withheld };
  const nodes = keyed(id, def.render(props, ctx));
  const sentence = def.describe(
    props,
    derived,
    ctx.masked ? { ...ctx, locale: hidingDerived(ctx.locale) } : ctx,
  );
  return {
    nodes,
    sentence,
    live: def.live ? { id, politeness: "polite", text: sentence } : undefined,
    derived,
    withheld,
  };
}

/**
 * Paints one primitive, falling back to its `degradesTo` target when it throws or its renderer is not loaded (its chunk
 * failed or was never requested). Cost: that of the primitive.
 */
export function paintNode(written: Props, ctx: RenderCtx, renderers: RendererMap): Piece {
  const props = resolveDynamicProps(written, ctx);
  const type = asString(props["type"], "");
  const id = asString(props["id"], "");
  try {
    const def = Object.hasOwn(renderers, type) ? renderers[type] : undefined;
    if (!def) throw new RenderError(`renderer for primitive type ${type} is not loaded`);
    return { ...paintWith(def, { id, props, ctx }), replaced: undefined };
  } catch (error) {
    const fallback = fallbackFor(props, ctx, renderers);
    if (!fallback) throw error;
    const kept = ctx.derived.get(id);
    const piece = paintWith(fallback.def, { id, props: fallback.props, ctx });
    // Values the original already derived stay available to dependents (e.g. a readout of `r.value`).
    const merged = { ...ctx.derived.get(id), ...kept };
    ctx.derived.set(id, merged);
    const failure = error instanceof Error ? error.message : String(error);
    return { ...piece, derived: merged, replaced: `${id}: ${type} -> ${fallback.to}`, failure };
  }
}

const phaseOf = (props: Props, renderers: RendererMap): number =>
  renderers[asString(props["type"], "")]?.phase ?? 0;

const MODEL_ID = "model";

/**
 * Public derived values: those of every primitive that is not withheld, plus the model's; while derived values are
 * masked only the model's, since the primitives' are the answer. O(primitives).
 */
export function publicDerived(
  ctx: RenderCtx,
  withheld: ReadonlySet<string>,
): Record<string, Derived> {
  const shown = (id: string): boolean => !withheld.has(id) && (!ctx.masked || id === MODEL_ID);
  return Object.fromEntries([...ctx.derived].filter(([id]) => shown(id)));
}

/** Derives, renders and describes every primitive in phase order, then lays annotations on top (full render). */
export function paintPrimitives(
  ctx: RenderCtx,
  renderers: RendererMap,
  annotations: readonly unknown[] | undefined,
): Painted {
  const order = ctx.primitives
    .map((props, index) => ({ props, index }))
    .toSorted(
      (a, b) => phaseOf(a.props, renderers) - phaseOf(b.props, renderers) || a.index - b.index,
    );
  const pieces = order.map(({ props, index }) => ({
    index,
    piece: paintNode(props, ctx, renderers),
  }));
  const bySceneOrder = pieces.toSorted((a, b) => a.index - b.index).map((p) => p.piece);
  const withheld = new Set(
    ctx.primitives.filter((p) => isWithheld(p, ctx.revealed)).map((p) => asString(p["id"], "")),
  );
  return {
    nodes: [...pieces.flatMap((p) => p.piece.nodes), ...renderAnnotations(annotations, ctx)],
    sentences: bySceneOrder.map((p) => p.sentence).filter((s) => s !== ""),
    derived: publicDerived(ctx, withheld),
    live: bySceneOrder.flatMap((p) => (p.live ? [p.live] : [])),
    replaced: bySceneOrder.flatMap((p) => (p.replaced ? [p.replaced] : [])),
  };
}
