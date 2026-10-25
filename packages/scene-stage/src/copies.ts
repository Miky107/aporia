/** Copy authored definitions before defaults obscure which properties were overridden. */
export function expandCopies(input: unknown): unknown {
  if (!input || typeof input !== "object" || !("nodes" in input) || !Array.isArray(input.nodes))
    return input;
  const nodes = input.nodes as Record<string, unknown>[];
  const byId = new Map(nodes.map((n) => [n["id"], n]));
  const active = new Set<unknown>(),
    ready = new Map<unknown, Record<string, unknown>>();
  const expand = (node: Record<string, unknown>): Record<string, unknown> => {
    const id = node["id"],
      cached = ready.get(id);
    if (cached) return cached;
    if (active.has(id)) throw new Error("cyclic stage copies");
    active.add(id);
    const source = node["copyOf"] === undefined ? undefined : byId.get(node["copyOf"]);
    if (node["copyOf"] !== undefined && !source) throw new Error("unknown stage copy source");
    const result = source ? { ...expand(source), ...node } : node;
    active.delete(id);
    ready.set(id, result);
    return result;
  };
  return { ...input, nodes: nodes.map(expand) };
}
/** Clone a subtree with explicit, remapped identities, including internal connections. */
export function copyGroup(
  nodes: readonly Record<string, unknown>[],
  root: string,
  prefix: string,
): Record<string, unknown>[] {
  const selected = new Set([root]);
  for (let count = -1; count !== selected.size;) {
    count = selected.size;
    for (const node of nodes)
      if (selected.has(String(node["parent"]))) selected.add(String(node["id"]));
  }
  if (!nodes.some((n) => n["id"] === root)) throw new Error("unknown group copy source");
  const remap = (value: unknown): unknown =>
    typeof value === "string" && selected.has(value) ? `${prefix}${value}` : value;
  return nodes
    .filter((n) => selected.has(String(n["id"])))
    .map((node) => {
      const result: Record<string, unknown> = { ...node, id: remap(node["id"]) };
      for (const key of ["parent", "coordinates", "clip", "mask", "source", "copyOf"])
        if (key in node) result[key] = remap(node[key]);
      for (const key of ["from", "to", "place"]) {
        const anchor = node[key] as Record<string, unknown> | undefined;
        if (anchor) result[key] = { ...anchor, target: remap(anchor["target"]) };
      }
      return result;
    });
}
