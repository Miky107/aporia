import { MODELS, PROFILES, PROVIDERS, RUNTIME_POLICY } from "@aporia/core/generated";
import {
  catalogFromGenerated,
  createModelRegistry,
  policyFromGenerated,
  privacyForProfile,
  type ModelCatalog,
  type ModelRegistry,
  type PrivacyClass,
  type RuntimePolicy,
} from "@aporia/model-runtime";

export const DEFAULT_PROFILE = "local";

/** The tutor routes `dev` for tenancy local and `cloud` for every other tenancy; the selected profile is mapped onto both keys. */
const ROUTE_KEYS = ["dev", "cloud"] as const;

export const profileFromEnv = (env: Readonly<Record<string, string | undefined>>): string => {
  const raw = env.APORIA_PROFILE;
  return raw === undefined || raw === "" ? DEFAULT_PROFILE : raw;
};

const isKnown = (profile: string): profile is keyof typeof PROFILES => profile in PROFILES;

/** Catalog restricted to one profile: tiers keep only that profile's lists, under every routing key. */
export function selectProfile(catalog: ModelCatalog, profile: string): ModelCatalog {
  const tiers = Object.fromEntries(
    Object.entries(catalog.tiers).map(([tier, lists]) => [tier, Object.fromEntries(ROUTE_KEYS.map((key) => [key, lists?.[profile] ?? []]))]),
  );
  const models = catalog.models.filter((m) => (m.profiles ?? []).includes(profile)).map((m) => ({ ...m, profiles: [...ROUTE_KEYS] }));
  return { ...catalog, tiers, models };
}

export interface ProfileSetup {
  readonly profile: string;
  readonly catalog: ModelCatalog;
  readonly registry: ModelRegistry;
  readonly policy: RuntimePolicy;
  /** `local_only` only when the profile admits no cloud-hosted model. */
  readonly privacy: PrivacyClass;
}

/** Resolves a profile from the generated contracts; throws on an unknown profile or an inconsistent catalog (usage errors). */
export function setupProfile(profile: string): ProfileSetup {
  if (!isKnown(profile)) {
    throw new Error(`unknown APORIA_PROFILE "${profile}"; known: ${Object.keys(PROFILES).join(", ")}`);
  }
  const full = catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES }, { profile });
  const catalog = selectProfile(full, profile);
  const registry = createModelRegistry(catalog);
  if (!registry.ok) {
    throw new Error(`invalid catalog for profile "${profile}": ${registry.error.join("; ")}`);
  }
  const privacy = privacyForProfile(PROFILES[profile].allowPrivacy);
  return { profile, catalog, registry: registry.value, policy: policyFromGenerated(RUNTIME_POLICY), privacy };
}
