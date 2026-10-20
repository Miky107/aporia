import type { CredentialVault, ProviderCredential } from "../../ports/credential-vault.js";

/** Process-local vault: keys live in memory only, are never logged and vanish on restart. */
export function createMemoryCredentialVault(): CredentialVault & { has(ownerId: string, provider: string): boolean } {
  const store = new Map<string, ProviderCredential>();
  const keyOf = (ownerId: string, provider: string): string => `${ownerId}:${provider}`;
  return {
    put: (ownerId, credential) => {
      store.set(keyOf(ownerId, credential.provider), credential);
      return Promise.resolve();
    },
    has: (ownerId, provider) => store.has(keyOf(ownerId, provider)),
  };
}
