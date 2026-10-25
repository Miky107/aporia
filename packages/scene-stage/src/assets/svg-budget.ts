import type { VNode } from "@aporia/scene-runtime/vdom";
const DEFINITIONS = new Set([
  "defs",
  "symbol",
  "clipPath",
  "mask",
  "linearGradient",
  "radialGradient",
]);
const LIMIT = 50000;
/** Count reused definitions by multiplicity without expanding them into DOM or geometry. */
export function expandedSvgBudget(tree: VNode): void {
  const byId = new Map<string, VNode>(),
    cache = new WeakMap<VNode, Map<boolean, number>>(),
    active = new Set<VNode>();
  const index = (node: VNode): void => {
    const id = node.attrs["id"];
    if (typeof id === "string") byId.set(id, node);
    for (const child of node.children) if (typeof child === "object") index(child);
  };
  index(tree);
  const cost = (node: VNode, referenced = false): number => {
    if (!referenced && DEFINITIONS.has(node.tag)) return 0;
    const prior = cache.get(node)?.get(referenced);
    if (prior !== undefined) return prior;
    if (active.has(node)) throw new Error("cyclic SVG geometry");
    active.add(node);
    const children = node.children.filter((c): c is VNode => typeof c === "object");
    const targets = references(node).flatMap((id) => {
      const target = byId.get(id);
      return target ? [target] : [];
    });
    const total =
      ownCost(node) +
      1 +
      children.reduce((n, c) => n + cost(c), 0) +
      targets.reduce((n, c) => n + cost(c, true), 0);
    if (total > LIMIT) throw new Error("SVG exceeds expanded geometry budget");
    active.delete(node);
    let modes = cache.get(node);
    if (!modes) {
      modes = new Map();
      cache.set(node, modes);
    }
    modes.set(referenced, total);
    return total;
  };
  cost(tree);
}
function references(node: VNode): string[] {
  return Object.entries(node.attrs).flatMap(([key, value]) => {
    if (key === "href" || key === "xlink:href") return [String(value).slice(1)];
    const match = /^url\(#([A-Za-z][\w-]*)\)$/.exec(String(value));
    return match?.[1] ? [match[1]] : [];
  });
}
function ownCost(node: VNode): number {
  if (node.tag === "circle" || node.tag === "ellipse") return 96;
  if (node.tag === "rect") return 4;
  if (node.tag === "line") return 2;
  if (node.tag === "text" || node.tag === "tspan")
    return node.children.reduce((sum, c) => sum + (typeof c === "string" ? c.length * 4 : 0), 0);
  return [node.attrs["d"], node.attrs["points"]].reduce<number>(
    (sum, v) =>
      sum +
      (typeof v === "string"
        ? Math.ceil((v.match(/[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi)?.length ?? 0) / 2)
        : 0),
    0,
  );
}
