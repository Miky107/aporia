import { PROVIDER_ALIASES, PROVIDER_REGISTRY, type ProviderSpec } from "@aporia/core/generated";

/**
 * Providers a learner can connect with their own key or sign-in (ADR-012). The list is the generated registry
 * (contracts/providers.yaml), in routing order. Text providers run through model-runtime's adapters, chosen by
 * `adapter`; speech providers are stored for the voice path and never route a tutor task.
 */
export type ByokProvider = ProviderSpec;

/** In routing order: when several connections serve a tier, the earlier one is tried first. */
export const BYOK_PROVIDERS: readonly ByokProvider[] = PROVIDER_REGISTRY;

/** Legacy ids (e.g. `custom`) map to a registered provider; the lookup ignores inherited keys such as `constructor`. */
export function normalizeProviderId(id: string): string {
  const alias = Object.hasOwn(PROVIDER_ALIASES, id) ? PROVIDER_ALIASES[id] : undefined;
  return alias ?? id;
}

export function byokProvider(id: string): ByokProvider | undefined {
  const normalized = normalizeProviderId(id);
  return BYOK_PROVIDERS.find((provider) => provider.id === normalized);
}

export function isRoutable(provider: ByokProvider): boolean {
  return provider.adapter !== undefined;
}

/** Free-text providers accept any model id the endpoint serves; models.yaml has no entries for them. */
export function isFreeText(provider: ByokProvider): boolean {
  return isRoutable(provider) && provider.catalogProvider === undefined;
}

/**
 * The base URL a connection calls: the registry's for `fixed`, the learner's or the preset for `preset-editable`, the
 * learner's for `required`, and undefined (the adapter default) for `none`.
 */
export function effectiveBaseUrl(
  provider: ByokProvider,
  learnerValue: string | undefined,
): string | undefined {
  switch (provider.baseUrl.mode) {
    case "none":
      return undefined;
    case "fixed":
      return provider.baseUrl.value;
    case "preset-editable":
      return learnerValue ?? provider.baseUrl.value;
    case "required":
      return learnerValue;
  }
}

/** Position in routing order; unknown ids sort last. */
export function routingRank(id: string): number {
  const index = BYOK_PROVIDERS.findIndex((provider) => provider.id === id);
  return index === -1 ? BYOK_PROVIDERS.length : index;
}
