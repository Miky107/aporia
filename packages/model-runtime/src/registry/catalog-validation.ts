import type { ModelCatalog, ModelEntry } from "./catalog-schema.js";

const PRICE_FIELDS = [
  "inputPerMTok",
  "outputPerMTok",
  "cacheReadPerMTok",
  "cacheWritePerMTok",
] as const;

/** Agent backends run under the learner's own plan, so Aporia has no per-token price for them (ADR-046). */
const isPlanBacked = (model: ModelEntry, catalog: ModelCatalog): boolean =>
  catalog.providers[model.provider]?.adapter === "agent";

function modelProblems(model: ModelEntry, catalog: ModelCatalog): string[] {
  const problems: string[] = [];
  if (!(model.provider in catalog.providers))
    problems.push(`model ${model.id}: unknown provider ${model.provider}`);
  if (
    model.privacy === "cloud" &&
    !isPlanBacked(model, catalog) &&
    PRICE_FIELDS.some((f) => model.pricing[f] === null)
  ) {
    problems.push(`model ${model.id}: cloud model with null pricing`);
  }
  if (model.features.maxOutputTokens > model.contextWindow)
    problems.push(`model ${model.id}: maxOutputTokens exceeds contextWindow`);
  return problems;
}

/** Boot-time catalog checks (ADR-034 §8): duplicates, dangling references, null cloud pricing. */
export function validateCatalog(catalog: ModelCatalog): readonly string[] {
  const ids = new Set<string>();
  const problems = catalog.models.flatMap((m) => {
    const dup = ids.has(m.id) ? [`duplicate model id ${m.id}`] : [];
    ids.add(m.id);
    return [...dup, ...modelProblems(m, catalog)];
  });
  const tierProblems = Object.entries(catalog.tiers).flatMap(([tier, profiles]) =>
    Object.entries(profiles ?? {}).flatMap(([profile, list]) =>
      list
        .filter((id) => !ids.has(id))
        .map((id) => `tiers.${tier}.${profile}: unknown model ${id}`),
    ),
  );
  return [...problems, ...tierProblems];
}
