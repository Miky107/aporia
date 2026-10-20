import { isRecord, type Props } from "../../props/read.js";
import type { CitationSpec } from "../../spec-extensions.js";
import { listOf } from "../shared/list-source.js";
import type { RenderCtx } from "../types.js";

const asIds = (value: unknown): string[] => (Array.isArray(value) ? (value as unknown[]).filter((v): v is string => typeof v === "string") : []);

/** Claim ids in the `claim` fields of the list-valued props of one primitive (and its own `claim` object). */
function claimsOfPrimitive(target: Props, ctx: RenderCtx): string[] {
  const items = Object.keys(target).flatMap((key) => listOf(target, key, ctx).filter(isRecord));
  const own = isRecord(target["claim"]) ? [target["claim"]] : [];
  return [...items, ...own].flatMap((item) => {
    const id = own.includes(item) ? item["id"] : item["claim"];
    return typeof id === "string" ? [id] : [];
  });
}

/** Claim ids mentioned by the items of the primitives listed in `for`. */
function claimsOfTargets(props: Props, ctx: RenderCtx): Set<string> {
  const targets = new Set(asIds(props["for"]));
  return new Set(ctx.primitives.filter((p) => targets.has(String(p["id"]))).flatMap((p) => claimsOfPrimitive(p, ctx)));
}

/** O(C + K) Citation ids cited by the given claims. */
function citedBy(claimIds: ReadonlySet<string>, ctx: RenderCtx): Set<string> {
  const ids = ctx.ext.claims.filter((c) => claimIds.has(c.id)).flatMap((c) => c.grounding.citations ?? []);
  return new Set(ids);
}

/**
 * O(C + K) Citations to show: those named in `citations`, else those cited by the claims of the `for` primitives,
 * else every declared citation (declaration order).
 */
export function selectCitations(props: Props, ctx: RenderCtx): readonly CitationSpec[] {
  const named = new Set(asIds(props["citations"]));
  const wanted = named.size > 0 ? named : citedBy(claimsOfTargets(props, ctx), ctx);
  const chosen = wanted.size > 0 ? ctx.ext.citations.filter((c) => wanted.has(c.id)) : ctx.ext.citations;
  return chosen.length > 0 ? chosen : ctx.ext.citations;
}

/** O(C + K) Claim ids that cite each citation id. */
export function claimsByCitation(ctx: RenderCtx): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const claim of ctx.ext.claims) {
    for (const c of claim.grounding.citations ?? []) map.set(c, [...(map.get(c) ?? []), claim.id]);
  }
  return map;
}
