import { isSlug } from "../domain/slug.js";
export function assetHash(ref: string): string {
  const hash = ref.replace(/^sha256:/, "");
  if (!/^[a-f\d]{64}$/.test(hash)) throw new Error("invalid asset reference");
  return hash;
}
export function assetUri(project: string, ref: string): string {
  if (!isSlug(project)) throw new Error("invalid asset project");
  return `aporia://projects/${project}/assets/${assetHash(ref)}`;
}
export function assetRefs(spec: unknown): string[] {
  if (!spec || typeof spec !== "object") return [];
  const primitives = (spec as { primitives?: unknown[] }).primitives;
  if (!Array.isArray(primitives)) return [];
  const refs = primitives.flatMap((raw) => {
    const p = raw as {
      type?: string;
      composition?: { nodes?: { asset?: string }[] };
      assets?: string[];
    };
    return p.type === "stage"
      ? (p.composition?.nodes?.flatMap((n) => (n.asset ? [n.asset] : [])) ?? [])
      : p.type === "sandbox"
        ? (p.assets ?? [])
        : [];
  });
  if (new Set(refs).size > 16) throw new Error("figure exceeds referenced asset budget");
  return [...new Set(refs)];
}
