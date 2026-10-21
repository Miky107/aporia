import { degradationChain } from "./degrade/fallback.js";
import type { PrimitiveDef, RendererMap } from "./primitives/types.js";
import { PRIMITIVE_RENDERERS, type RendererLoader } from "./registry.js";

/** Renderers loaded so far. Module state: every render in this runtime instance shares it. */
const loaded = new Map<string, PrimitiveDef>();

/** Loads in flight, so concurrent callers share one import. Removed on settle, so a failed chunk is retried next time. */
const inFlight = new Map<string, Promise<void>>();

const loaderOf = (type: string): RendererLoader | undefined =>
  Object.hasOwn(PRIMITIVE_RENDERERS, type) ? PRIMITIVE_RENDERERS[type] : undefined;

function loadOne(type: string, load: RendererLoader): Promise<void> {
  const pending = inFlight.get(type);
  if (pending) return pending;
  const settled = load()
    .then((def) => {
      loaded.set(type, def);
    })
    .finally(() => {
      inFlight.delete(type);
    });
  inFlight.set(type, settled);
  return settled;
}

/**
 * Loads the renderers for `types`, every type they could degrade to, and the table (the ladder's drawn last resort), so a
 * render that needs them stays synchronous. Unknown types are ignored. Never rejects: a chunk that fails to load stays out
 * of the map, and the ladder degrades past it. O(types + chunks not yet loaded).
 */
export async function preloadRenderers(types: Iterable<string>): Promise<void> {
  const wanted = new Set([...types, "table"].flatMap((type) => degradationChain(type)));
  const pending = [...wanted].flatMap((type) => {
    const load = loaderOf(type);
    return load && !loaded.has(type) ? [loadOne(type, load)] : [];
  });
  await Promise.allSettled(pending);
}

/** Loads every renderer. Afterwards the synchronous API has the whole catalog (Node, SSR, tests). */
export function loadAllRenderers(): Promise<void> {
  return preloadRenderers(Object.keys(PRIMITIVE_RENDERERS));
}

/** The renderers loaded so far, by type. A type missing here degrades like one whose renderer failed. O(loaded). */
export function loadedRenderers(): RendererMap {
  return Object.fromEntries(loaded);
}
