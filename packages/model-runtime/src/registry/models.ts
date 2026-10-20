import { capabilityMask, type Capability, type ModelCapabilities } from "../domain/capabilities.js";
import { err, ok, type Result } from "../domain/either.js";
import type { ModelId, Tier } from "../domain/ids.js";
import { TIER_ORDER } from "../domain/ids.js";
import { validateCatalog } from "./catalog-validation.js";
import type { ModelCatalog, ModelEntry } from "./catalog-schema.js";

export interface RouteQuery {
  readonly tier: Tier;
  /** Key of the tier's candidate list (`cloud`, `dev`, ...). */
  readonly profile: string;
  readonly privacy: "cloud" | "local_only";
  readonly needs: readonly Capability[];
}

export interface ModelRegistry {
  readonly catalog: ModelCatalog;
  get(id: ModelId): ModelEntry | undefined;
  capabilitiesOf(entry: ModelEntry): ModelCapabilities;
  /** O(1): ordered candidates precomputed per (tier, profile, privacy class, needs bitmask). */
  candidates(query: RouteQuery): readonly ModelEntry[];
}

const EMPTY: readonly ModelEntry[] = [];
const indexKey = (tier: Tier, profile: string, privacyClass: string, mask: number): string =>
  `${tier}|${profile}|${privacyClass}|${String(mask)}`;

/** Every submask of `mask` (including 0), so that "needs ⊆ capabilities" becomes an exact-key lookup. */
function* submasks(mask: number): Generator<number> {
  let sub = mask;
  for (;;) {
    yield sub;
    if (sub === 0) return;
    sub = (sub - 1) & mask;
  }
}

function push(index: Map<string, ModelEntry[]>, key: string, entry: ModelEntry): void {
  const list = index.get(key);
  if (list) list.push(entry);
  else index.set(key, [entry]);
}

function buildIndex(catalog: ModelCatalog, byId: ReadonlyMap<ModelId, ModelEntry>): Map<string, ModelEntry[]> {
  const index = new Map<string, ModelEntry[]>();
  for (const tier of TIER_ORDER) {
    for (const [profile, ids] of Object.entries(catalog.tiers[tier] ?? {})) indexProfile(index, tier, profile, ids.flatMap((id) => byId.get(id) ?? []));
  }
  return index;
}

function indexProfile(index: Map<string, ModelEntry[]>, tier: Tier, profile: string, entries: readonly ModelEntry[]): void {
  for (const entry of entries) indexEntry(index, tier, profile, entry);
}

function indexEntry(index: Map<string, ModelEntry[]>, tier: Tier, profile: string, entry: ModelEntry): void {
  const classes = entry.privacy === "local" ? ["any", "local_only"] : ["any"];
  for (const sub of submasks(capabilityMask(entry.capabilities))) {
    for (const cls of classes) push(index, indexKey(tier, profile, cls, sub), entry);
  }
}

export function toCapabilities(entry: ModelEntry): ModelCapabilities {
  return { ...entry.features, contextWindow: entry.contextWindow };
}

export function createModelRegistry(catalog: ModelCatalog): Result<ModelRegistry, readonly string[]> {
  const problems = validateCatalog(catalog);
  if (problems.length > 0) return err(problems);
  const byId = new Map(catalog.models.map((m) => [m.id, m] as const));
  const index = buildIndex(catalog, byId);
  return ok({
    catalog,
    get: (id) => byId.get(id),
    capabilitiesOf: toCapabilities,
    candidates: (q) =>
      index.get(indexKey(q.tier, q.profile, q.privacy === "local_only" ? "local_only" : "any", capabilityMask(q.needs))) ?? EMPTY,
  });
}
