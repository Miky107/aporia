import type { CredentialVault, ProviderCredential } from "../../ports/credential-vault.js";
import { openCredentialEnvelope, sealCredential } from "../crypto/credential-seal.js";
import type { Keyring } from "../crypto/keyring.js";

export interface MemoryCredentialVault extends CredentialVault {
  has(ownerId: string, provider: string): boolean;
  /** Test and tooling accessor. It returns the plaintext, so it must never reach an HTTP response. */
  open(ownerId: string, provider: string): ProviderCredential | undefined;
}

/** Process-local vault. Credentials are sealed under the keyring, never logged, and lost on restart. */
export function createMemoryCredentialVault(keyring: Keyring): MemoryCredentialVault {
  const store = new Map<string, string>();
  const keyOf = (ownerId: string, provider: string): string => `${ownerId}:${provider}`;
  return {
    put: (ownerId, credential) =>
      new Promise<void>((resolve) => {
        store.set(
          keyOf(ownerId, credential.provider),
          sealCredential(keyring, ownerId, credential),
        );
        resolve();
      }),
    has: (ownerId, provider) => store.has(keyOf(ownerId, provider)),
    open: (ownerId, provider) => {
      const sealed = store.get(keyOf(ownerId, provider));
      return sealed === undefined
        ? undefined
        : openCredentialEnvelope(keyring, ownerId, provider, sealed);
    },
  };
}
