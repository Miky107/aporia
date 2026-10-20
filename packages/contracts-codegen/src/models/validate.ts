import { ContractError } from "../schema/types.js";
import { ModelsDocSchema, type ModelDef, type ModelsDoc } from "./schema.js";

function duplicates(ids: readonly string[]): readonly string[] {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

function modelProblems(model: ModelDef, doc: ModelsDoc): readonly string[] {
  const at = `models.${model.id}`;
  const problems: string[] = [];
  if (!(model.provider in doc.providers)) problems.push(`${at}: unknown provider "${model.provider}"`);
  if (!(model.tier in doc.tiers)) problems.push(`${at}: unknown tier "${model.tier}"`);
  if (model.pricing === null && model.privacy !== "local") problems.push(`${at}: non-local models need pricing`);
  if (model.maxOutput > model.contextWindow) problems.push(`${at}: maxOutput exceeds contextWindow`);
  problems.push(...consistencyProblems(model, at));
  return problems;
}

/** Cross-field facts that must agree: cache kind vs markers and streaming usage. */
function consistencyProblems(model: ModelDef, at: string): readonly string[] {
  const { promptCache: cache, streaming } = model;
  return [
    ...(cache.kind === "explicit-markers" && cache.maxMarkers === 0 ? [`${at}: explicit-markers cache needs maxMarkers > 0`] : []),
    ...(cache.kind !== "explicit-markers" && cache.maxMarkers > 0 ? [`${at}: maxMarkers only applies to explicit-markers cache`] : []),
    ...(!streaming.supported && streaming.usageInStream ? [`${at}: usageInStream needs streaming.supported`] : []),
  ];
}

function tierProblems(doc: ModelsDoc): readonly string[] {
  return Object.entries(doc.tiers).flatMap(([name, tier]) => {
    if (tier.degradesTo === null) return [];
    if (!(tier.degradesTo in doc.tiers)) return [`tiers.${name}: degradesTo unknown tier "${tier.degradesTo}"`];
    return reachesSelf(name, doc) ? [`tiers.${name}: degradesTo forms a cycle`] : [];
  });
}

function reachesSelf(start: string, doc: ModelsDoc): boolean {
  const seen = new Set<string>();
  let current = doc.tiers[start]?.degradesTo ?? null;
  while (current !== null && !seen.has(current)) {
    if (current === start) return true;
    seen.add(current);
    current = doc.tiers[current]?.degradesTo ?? null;
  }
  return false;
}

function profileProblems(doc: ModelsDoc): readonly string[] {
  const byId = new Map(doc.models.map((m) => [m.id, m]));
  return Object.entries(doc.profiles).flatMap(([name, profile]) => {
    const missingTiers = Object.keys(doc.tiers).filter((t) => !(t in profile.tiers)).map((t) => `profiles.${name}: no candidates for tier "${t}"`);
    const entries = Object.entries(profile.tiers).flatMap(([tier, ids]) =>
      ids.flatMap((id) => {
        const model = byId.get(id);
        const at = `profiles.${name}.tiers.${tier}`;
        if (model === undefined) return [`${at}: unknown model "${id}"`];
        return profile.allowPrivacy.includes(model.privacy) ? [] : [`${at}: "${id}" has privacy ${model.privacy}, not allowed by the profile`];
      }),
    );
    const needsUrl = Object.entries(doc.providers).filter(([, p]) => p.baseUrlRequired === true).map(([k]) => k);
    const usedProviders = new Set(Object.values(profile.tiers).flat().map((id) => byId.get(id)?.provider));
    const urls = needsUrl.filter((p) => usedProviders.has(p) && profile.providers?.[p] === undefined).map((p) => `profiles.${name}: provider "${p}" needs a baseUrl`);
    const unknown = Object.keys(profile.providers ?? {}).filter((p) => !(p in doc.providers)).map((p) => `profiles.${name}.providers: unknown provider "${p}"`);
    return [...missingTiers, ...entries, ...urls, ...unknown];
  });
}

/** Parses models.yaml (v2) and runs the cross-reference checks; throws one ContractError listing everything. */
export function parseModels(raw: unknown): ModelsDoc {
  const parsed = ModelsDocSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ContractError(`models.yaml: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  const doc = parsed.data;
  const problems = [
    ...duplicates(doc.models.map((m) => m.id)).map((id) => `duplicate model id "${id}"`),
    ...doc.models.flatMap((m) => modelProblems(m, doc)),
    ...tierProblems(doc),
    ...profileProblems(doc),
  ];
  if (problems.length > 0) throw new ContractError(`models.yaml invalid:\n- ${problems.join("\n- ")}`);
  return doc;
}
