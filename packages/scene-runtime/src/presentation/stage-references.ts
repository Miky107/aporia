const object = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export function stageReference(primitive: unknown, parts: readonly string[]): boolean {
  const composition = object(object(primitive)["composition"]),
    nodes = composition["nodes"];
  if (parts[0] === "_camera") return cameraReference(composition, parts);
  if (!Array.isArray(nodes)) return false;
  const node: unknown = effectiveNode(nodes, String(parts[0]));
  if (!node) return false;
  if (parts.length === 1) return true;
  const n = object(node),
    part = parts[1] ?? "";
  if (parts.length !== 2) return false;
  return subpartExists(n, part);
}
function subpartExists(n: Record<string, unknown>, part: string): boolean {
  if (n["kind"] === "math") return Object.hasOwn(object(n["parts"]), part);
  if (n["kind"] === "svg") return Array.isArray(n["assetParts"]) && n["assetParts"].includes(part);
  if (n["kind"] === "matrix") return cellExists(n["values"], part);
  if (n["kind"] === "space3d") return containsId(object(n["scene"])["objects"], part);
  return false;
}
function cellExists(raw: unknown, part: string): boolean {
  const match = /^cell_(\d+)_(\d+)$/.exec(part);
  if (!match || !Array.isArray(raw)) return false;
  const row: unknown = raw[Number(match[1])];
  return Array.isArray(row) && Number(match[2]) < row.length;
}
function containsId(value: unknown, id: string): boolean {
  if (Array.isArray(value)) return value.some((v) => containsId(v, id));
  const o = object(value);
  return o["id"] === id || Object.values(o).some((v) => containsId(v, id));
}
export function stageViewportExists(spec: unknown, ref: string): boolean {
  const [slot, id, ...tail] = ref.split("."),
    primitives = object(spec)["primitives"];
  if (!id || tail.length || !Array.isArray(primitives)) return false;
  const primitive: unknown = primitives.find(
    (p: unknown) => object(p)["id"] === slot && object(p)["type"] === "stage",
  );
  const views = object(object(primitive)["composition"])["viewports"];
  return Array.isArray(views) ? views.some((v: unknown) => object(v)["id"] === id) : id === "main";
}

function cameraReference(composition: Record<string, unknown>, parts: readonly string[]): boolean {
  const views = composition["viewports"];
  return (
    parts.length === 2 &&
    (Array.isArray(views)
      ? views.some((v: unknown) => object(v)["id"] === parts[1])
      : parts[1] === "main")
  );
}

function effectiveNode(
  nodes: readonly unknown[],
  id: string,
  seen = new Set<string>(),
): Record<string, unknown> | undefined {
  if (seen.size >= 12 || seen.has(id)) return undefined;
  seen.add(id);
  const raw: unknown = nodes.find((node) => object(node)["id"] === id);
  if (!raw) return undefined;
  const node = object(raw),
    source = node["copyOf"];
  return typeof source === "string" ? { ...effectiveNode(nodes, source, seen), ...node } : node;
}
