import type { ModelCatalog, ModelEntry } from "@aporia/model-runtime";
import { MODEL_TIERS, type ModelTier, type TierModels } from "../../ports/credential-vault.js";
import { isFreeText, isRoutable, type ByokProvider } from "./providers.js";

/** The full models.yaml catalog (tier lists keyed by every profile name) and the profile the operator selected. */
export interface TierSource {
  readonly catalog: ModelCatalog;
  readonly profile: string;
}

export interface TierChoice {
  readonly selected: string | null;
  /** What runs when nothing is selected: the models.yaml default, or for free-text providers the nearest pick. */
  readonly default: string | null;
  readonly options: readonly string[];
  readonly freeText: boolean;
}
export type TierChoices = Readonly<Record<ModelTier, TierChoice>>;

/** A learner's pick per tier; null clears it. */
export type TierPicks = Readonly<Partial<Record<ModelTier, string | null | undefined>>>;

/** Every tutor task asks for structured output; a model without it can never be routed. */
const REQUIRED_CAPABILITY = "structured_output";
const FALLBACK_PROFILE = "default";
/** Any provider model id: 1–200 characters, no whitespace or control characters. */
const MODEL_ID_PATTERN = /^[^\s\p{Cc}]{1,200}$/u;

/**
 * Where an unpicked free-text tier borrows its model. Never upwards first: an unpicked tier costs at most what the
 * learner chose for a cheaper one, and only borrows a dearer pick when no cheaper one exists.
 */
const NEAREST: Readonly<Record<ModelTier, readonly ModelTier[]>> = {
  economy: ["intermediate", "advanced"],
  intermediate: ["economy", "advanced"],
  advanced: ["intermediate", "economy"],
};

function servedModels(source: TierSource, catalogProvider: string): readonly ModelEntry[] {
  return source.catalog.models.filter(
    (model) =>
      model.provider === catalogProvider &&
      model.privacy !== "local" &&
      model.capabilities.includes(REQUIRED_CAPABILITY),
  );
}

/** Catalog models of the provider that models.yaml places in this tier, by cost tier or by any profile's list. */
export function tierOptions(
  source: TierSource,
  provider: ByokProvider,
  tier: ModelTier,
): readonly string[] {
  if (provider.catalogProvider === undefined) return [];
  const listed = new Set(Object.values(source.catalog.tiers[tier] ?? {}).flat());
  return servedModels(source, provider.catalogProvider)
    .filter((model) => model.costTier === tier || listed.has(model.id))
    .map((model) => model.id);
}

function catalogDefault(
  source: TierSource,
  tier: ModelTier,
  options: readonly string[],
): string | null {
  const lists = source.catalog.tiers[tier] ?? {};
  const preferred = [...(lists[source.profile] ?? []), ...(lists[FALLBACK_PROFILE] ?? [])];
  return preferred.find((id) => options.includes(id)) ?? options[0] ?? null;
}

function nearestPick(picks: TierModels, tier: ModelTier): string | null {
  for (const other of NEAREST[tier]) {
    const pick = picks[other];
    if (pick !== undefined) return pick;
  }
  return null;
}

function choiceOf(
  source: TierSource,
  provider: ByokProvider,
  picks: TierModels,
  tier: ModelTier,
): TierChoice {
  const pick = picks[tier];
  if (isFreeText(provider)) {
    return {
      selected: pick ?? null,
      default: nearestPick(picks, tier),
      options: [],
      freeText: true,
    };
  }
  const options = tierOptions(source, provider, tier);
  const selected = pick !== undefined && options.includes(pick) ? pick : null;
  return { selected, default: catalogDefault(source, tier, options), options, freeText: false };
}

export function tierChoices(
  source: TierSource,
  provider: ByokProvider,
  picks: TierModels,
): TierChoices {
  return {
    economy: choiceOf(source, provider, picks, "economy"),
    intermediate: choiceOf(source, provider, picks, "intermediate"),
    advanced: choiceOf(source, provider, picks, "advanced"),
  };
}

/** The model each tier runs on: the learner's pick, else the default. Tiers with neither are left out. */
export function effectiveModels(
  source: TierSource,
  provider: ByokProvider,
  picks: TierModels,
): TierModels {
  if (!isRoutable(provider)) return {};
  const choices = tierChoices(source, provider, picks);
  const entries = MODEL_TIERS.flatMap((tier) => {
    const model = choices[tier].selected ?? choices[tier].default;
    return model === null ? [] : [[tier, model] as const];
  });
  return Object.fromEntries(entries);
}

function pickViolation(
  source: TierSource,
  provider: ByokProvider,
  tier: ModelTier,
  pick: string,
): string | undefined {
  if (isFreeText(provider)) {
    return MODEL_ID_PATTERN.test(pick) ? undefined : `${tier}: not a model id`;
  }
  return tierOptions(source, provider, tier).includes(pick)
    ? undefined
    : `${tier}: ${pick} is not offered for this tier`;
}

/** Problems with a learner's picks; empty when they can be stored. */
export function pickViolations(
  source: TierSource,
  provider: ByokProvider,
  picks: TierPicks,
): readonly string[] {
  if (!isRoutable(provider)) return [`${provider.id} has no text models`];
  return MODEL_TIERS.flatMap((tier) => {
    const pick = picks[tier];
    if (pick === undefined || pick === null) return [];
    const violation = pickViolation(source, provider, tier, pick);
    return violation === undefined ? [] : [violation];
  });
}

/** Applies picks over the stored ones: a string sets the tier, null clears it, an absent tier is kept. */
export function mergePicks(current: TierModels, picks: TierPicks): TierModels {
  const entries = MODEL_TIERS.flatMap((tier) => {
    const pick = picks[tier];
    const model = pick === undefined ? current[tier] : pick;
    return model === null || model === undefined ? [] : [[tier, model] as const];
  });
  return Object.fromEntries(entries);
}
