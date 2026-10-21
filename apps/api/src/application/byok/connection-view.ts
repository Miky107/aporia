import type { ProviderAuthMethod } from "@aporia/core/generated";
import type { CredentialStatus, StoredCredential } from "../../ports/credential-vault.js";
import { byokProvider, effectiveBaseUrl, isRoutable, normalizeProviderId } from "./providers.js";
import { tierChoices, type TierChoices, type TierSource } from "./tier-options.js";

/** A connection as the settings page sees it: never the key, only enough to recognise it. */
export interface ProviderConnectionView {
  readonly provider: string;
  readonly auth: { readonly method: ProviderAuthMethod };
  /** The endpoint the connection calls, the registry's when the learner set none; null for the adapter default. */
  readonly baseUrl: string | null;
  readonly last4: string;
  readonly createdAt: string;
  readonly status: CredentialStatus;
  readonly validatedAt: string | null;
  readonly routable: boolean;
  readonly tiers: TierChoices;
}

const NO_CHOICE = { selected: null, default: null, options: [], freeText: false } as const;
const NO_TIERS: TierChoices = { economy: NO_CHOICE, intermediate: NO_CHOICE, advanced: NO_CHOICE };
/** Shorter keys show nothing: four characters of a short key are too much of it. */
const MIN_KEY_LENGTH_FOR_HINT = 12;
const HINT_LENGTH = 4;

export function lastFour(apiKey: string): string {
  return apiKey.length >= MIN_KEY_LENGTH_FOR_HINT ? apiKey.slice(-HINT_LENGTH) : "";
}

export function connectionView(
  source: TierSource,
  credential: StoredCredential,
): ProviderConnectionView | undefined {
  const provider = byokProvider(credential.provider);
  if (provider === undefined) return undefined;
  return {
    provider: provider.id,
    auth: { method: credential.auth },
    baseUrl: effectiveBaseUrl(provider, credential.baseUrl) ?? null,
    last4: lastFour(credential.apiKey),
    createdAt: credential.createdAt.toISOString(),
    status: credential.status,
    validatedAt: credential.validatedAt?.toISOString() ?? null,
    routable: isRoutable(provider),
    tiers: isRoutable(provider) ? tierChoices(source, provider, credential.models) : NO_TIERS,
  };
}

/** One view per provider; a legacy `custom` row and an `openai-compatible` row show as one (the first listed wins). */
export function connectionViews(
  source: TierSource,
  credentials: readonly StoredCredential[],
): readonly ProviderConnectionView[] {
  const seen = new Set<string>();
  return credentials.flatMap((credential) => {
    const id = normalizeProviderId(credential.provider);
    const view = seen.has(id) ? undefined : connectionView(source, credential);
    seen.add(id);
    return view === undefined ? [] : [view];
  });
}

/** The stored row behind a provider id, whether it was saved under the id or a legacy alias. */
export function findCredential(
  credentials: readonly StoredCredential[],
  provider: string,
): StoredCredential | undefined {
  const id = normalizeProviderId(provider);
  return credentials.find((credential) => normalizeProviderId(credential.provider) === id);
}
