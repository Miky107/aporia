// What a new figure version adds: ids of primitives, and of the rows, parts, spans, nodes or objects inside them, that the
// previous version did not have. The widget highlights them once (docs/UX.md §7).

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const idOf = (value: unknown): string | undefined => {
  if (!isObject(value)) return undefined;
  const id = value["id"];
  return typeof id === "string" || typeof id === "number" ? String(id) : undefined;
};

/** Identities inside one primitive: `<prim>.<childId>` for children with an id, `<prim>.<key>.<i>` for rows without. */
function childIdentities(prefix: string, value: unknown, out: Set<string>): void {
  if (Array.isArray(value)) return;
  if (!isObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (!Array.isArray(child)) {
      childIdentities(prefix, child, out);
      continue;
    }
    child.forEach((item, i) => {
      const id = idOf(item);
      if (id !== undefined) out.add(`${prefix}.${id}`);
      else if (isObject(item)) out.add(`${prefix}.${key}.${String(i)}`);
      childIdentities(prefix, item, out);
    });
  }
}

const primitivesOf = (spec: unknown): unknown[] => {
  const list = isObject(spec) ? spec["primitives"] : undefined;
  return Array.isArray(list) ? list : [];
};

/** Every identity a spec shows: primitive ids and their qualified children. */
export function identities(spec: unknown): Set<string> {
  const out = new Set<string>();
  for (const primitive of primitivesOf(spec)) {
    const id = idOf(primitive);
    if (id === undefined) continue;
    out.add(id);
    childIdentities(id, primitive, out);
  }
  return out;
}

/** Identities in `next` that `previous` lacks, in the order they appear. */
export function addedIds(previous: unknown, next: unknown): string[] {
  const before = identities(previous);
  return [...identities(next)].filter((id) => !before.has(id));
}
