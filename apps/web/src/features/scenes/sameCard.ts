import type { SceneCard } from "../thread/threadScenes";

/** Same own keys with identical values: entries are rebuilt each render but their fields are primitives or stable refs. */
function shallowEqual(a: object, b: object): boolean {
  const left = Object.entries(a);
  if (left.length !== Object.keys(b).length) {
    return false;
  }
  const right = b as Record<string, unknown>;
  return left.every(([key, value]) => Object.is(value, right[key]));
}

function sameList<T extends object>(
  a: readonly T[],
  b: readonly T[],
  same: (x: T, y: T) => boolean,
) {
  return a.length === b.length && a.every((item, index) => same(item, b[index] as T));
}

/**
 * Whether a rebuilt card would render the same. The column is rebuilt on every streamed token; only the card that is
 * streaming changes, so the others skip their render. Figures come from the thread store, which replaces a figure
 * when it changes, so identity is enough for them.
 */
export function sameCard(a: SceneCard, b: SceneCard): boolean {
  return (
    a.key === b.key &&
    a.current === b.current &&
    a.from === b.from &&
    (a.lead === b.lead || (a.lead !== null && b.lead !== null && shallowEqual(a.lead, b.lead))) &&
    sameList(a.figures, b.figures, Object.is) &&
    sameList(a.entries, b.entries, shallowEqual)
  );
}
