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
