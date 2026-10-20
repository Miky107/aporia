export interface PathRead {
  readonly found: boolean;
  readonly value: unknown;
}

const MISSING: PathRead = { found: false, value: undefined };

/** Reads a dotted path such as `prediction.kind`; numeric segments index arrays. */
export function readPath(root: unknown, dottedPath: string): PathRead {
  let current: unknown = root;
  for (const segment of dottedPath.split(".")) {
    if (typeof current !== "object" || current === null || !Object.hasOwn(current, segment)) {
      return MISSING;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return { found: true, value: current };
}

const INDEX_SEGMENT = /^\d+$/;

/**
 * Every value a dotted path reaches, for scopes that may cover many elements. A numeric segment indexes an
 * array; any other segment applied to an array is applied to each element (`factPack.facts.text` reads the
 * `text` of every fact). A path that reaches nothing yields an empty list.
 */
export function collectPaths(root: unknown, dottedPath: string): unknown[] {
  return reach(root, dottedPath.split("."));
}

function reach(current: unknown, segments: readonly string[]): unknown[] {
  if (segments.length === 0) return [current];
  const [head = "", ...rest] = segments;
  if (Array.isArray(current)) {
    if (INDEX_SEGMENT.test(head)) {
      const item: unknown = current[Number(head)];
      return item === undefined ? [] : reach(item, rest);
    }
    return current.flatMap((item: unknown) => reach(item, segments));
  }
  if (typeof current !== "object" || current === null || !Object.hasOwn(current, head)) return [];
  return reach((current as Record<string, unknown>)[head], rest);
}
