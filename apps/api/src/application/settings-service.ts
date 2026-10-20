import { invalid } from "../domain/errors.js";
import type { CredentialVault, ProviderCredential } from "../ports/credential-vault.js";
import type { UrlPolicy } from "../ports/url-policy.js";

export type { ProviderCredential };

export interface SettingsService {
  /** Stores a bring-your-own-key credential after the base URL passed the SSRF policy. */
  storeProviderCredential(ownerId: string, credential: ProviderCredential): Promise<void>;
}

export function createSettingsService(vault: CredentialVault, urls: UrlPolicy): SettingsService {
  return {
    storeProviderCredential: async (ownerId, credential) => {
      if (credential.baseUrl !== undefined) {
        const violations = await urls.violations(credential.baseUrl);
        if (violations.length > 0) throw invalid(`baseUrl refused: ${violations.join(", ")}`);
      }
      await vault.put(ownerId, credential);
    },
  };
}
