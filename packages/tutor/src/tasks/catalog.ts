import { PRIMITIVES, primitivesForInteraction, type PrimitiveMeta, type PrimitiveType } from "@aporia/core/generated";

type InteractionKind = Parameters<typeof primitivesForInteraction>[0];

const metaOf = (type: PrimitiveType): PrimitiveMeta => PRIMITIVES[type];

/** A primitive that is its own frame says so; any other names the frame(s) it sits in. */
const frameOf = (m: PrimitiveMeta): string => (m.frames.includes("self") ? "frames: self" : `frame ${m.frame}`);

const card = (m: PrimitiveMeta): string => `- ${m.type} (${m.family}, ${frameOf(m)}): ${m.description}`;

const full = (m: PrimitiveMeta): string =>
  JSON.stringify({ type: m.type, frames: m.frames, props: m.props, bindable: m.bindable, derived: m.derived });

/** One line per primitive: the whole catalog stays visible to the composer at a few hundred tokens. */
export const CATALOG_CARDS: string = (Object.values(PRIMITIVES) as readonly PrimitiveMeta[]).map(card).join("\n");

const excerpts = new Map<string, string>();

/** Full prop schemas only for the primitives that serve the requested interaction (R-11 excerpt); memoized per kind. */
export function catalogExcerpt(kind: string | undefined): string {
  const key = kind ?? "";
  const hit = excerpts.get(key);
  if (hit !== undefined) return hit;
  const text = kind === undefined ? "" : primitivesForInteraction(kind as InteractionKind).map((t) => full(metaOf(t))).join("\n");
  excerpts.set(key, text);
  return text;
}
