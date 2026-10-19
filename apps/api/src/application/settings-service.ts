export interface ProviderCredential {
  readonly provider: string;
  readonly apiKey: string;
  readonly baseUrl: string | undefined;
}

export interface SettingsService {
  /** TODO(ADR-012): validate the key with the provider and store it encrypted. Phase 0 persists nothing. */
  storeProviderCredential(credential: ProviderCredential): Promise<void>;
}

export function createSettingsService(): SettingsService {
  return {
    storeProviderCredential: () => Promise.resolve(),
  };
}
