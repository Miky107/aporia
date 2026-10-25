interface PaintNode {
  attrs: Record<string, string>;
  children: (PaintNode | string)[];
}
const KEYS = ["opacity", "fill-opacity", "stroke-opacity", "stop-opacity"] as const;
type AlphaKey = (typeof KEYS)[number];
const INHERITED = new Set<AlphaKey>(["fill-opacity", "stroke-opacity"]);
const DEFAULTS: Record<AlphaKey, number> = {
  opacity: 1,
  "fill-opacity": 1,
  "stroke-opacity": 1,
  "stop-opacity": 1,
};
/** Freeze imported paint values before animation adds independent visual opacity factors. */
export function normalizeSvgOpacity(
  node: PaintNode,
  parent: Readonly<Record<AlphaKey, number>> = DEFAULTS,
): void {
  const computed = { ...DEFAULTS };
  for (const key of KEYS) {
    const raw = node.attrs[key];
    computed[key] = alpha(raw, parent[key], INHERITED.has(key));
    if (raw !== undefined) node.attrs[key] = String(computed[key]);
  }
  for (const child of node.children)
    if (typeof child === "object") normalizeSvgOpacity(child, computed);
}
function alpha(value: string | undefined, inherited: number, inherits: boolean): number {
  if (value === undefined) return inherits ? inherited : 1;
  const raw = value.trim().toLowerCase();
  if (raw === "inherit") return inherited;
  if (raw === "initial") return 1;
  if (raw === "unset") return inherits ? inherited : 1;
  const result = Number(raw.replace(/%$/, "")) / (raw.endsWith("%") ? 100 : 1);
  return Math.max(0, Math.min(1, result));
}
