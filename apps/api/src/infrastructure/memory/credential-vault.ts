import type {
  CredentialVault,
  ProviderCredential,
  StoredCredential,
} from "../../ports/credential-vault.js";
import {
  openCredentialEnvelope,
  openCredentialRecord,
  sealCredential,
} from "../crypto/credential-seal.js";
import type { Keyring } from "../crypto/keyring.js";

export interface MemoryCredentialVault extends CredentialVault {
  has(ownerId: string, provider: string): boolean;
  /** Test and tooling accessor. It returns the plaintext, so it must never reach an HTTP response. */
  open(ownerId: string, provider: string): ProviderCredential | undefined;
}

interface Row {
  readonly provider: string;
  readonly sealed: string;
  readonly createdAt: Date;
  readonly validatedAt: Date | undefined;
}

/** Process-local vault. Credentials are sealed under the keyring, never logged, and lost on restart. */
export function createMemoryCredentialVault(
  keyring: Keyring,
  now: () => Date = () => new Date(),
): MemoryCredentialVault {
  const store = new Map<string, Row>();
  const keyOf = (ownerId: string, provider: string): string => `${ownerId}:${provider}`;
  const record = (ownerId: string, row: Row): StoredCredential => {
    const opened = openCredentialRecord(keyring, ownerId, row.provider, row.sealed);
    return {
      ...opened.credential,
      ...opened.meta,
      createdAt: row.createdAt,
      validatedAt: row.validatedAt,
    };
  };
  return {
    put: (ownerId, credential) => {
      const key = keyOf(ownerId, credential.provider);
      const previous = store.get(key);
      const models = previous === undefined ? {} : record(ownerId, previous).models;
      store.set(key, {
        provider: credential.provider,
        sealed: sealCredential(keyring, ownerId, credential, { status: "untested", models }),
        createdAt: now(),
        validatedAt: undefined,
      });
      return Promise.resolve();
    },
    list: (ownerId) =>
      Promise.resolve(
        [...store.entries()]
          .filter(([key]) => key.startsWith(`${ownerId}:`))
          .map(([, row]) => record(ownerId, row)),
      ),
    update: (ownerId, provider, change) => {
      const key = keyOf(ownerId, provider);
      const row = store.get(key);
      if (row === undefined) return Promise.resolve(false);
      const current = record(ownerId, row);
      const meta = {
        status: change.status ?? current.status,
        models: change.models ?? current.models,
      };
      store.set(key, {
        ...row,
        sealed: sealCredential(keyring, ownerId, current, meta),
        validatedAt: change.validatedAt ?? row.validatedAt,
      });
      return Promise.resolve(true);
    },
    remove: (ownerId, provider) => Promise.resolve(store.delete(keyOf(ownerId, provider))),
    has: (ownerId, provider) => store.has(keyOf(ownerId, provider)),
    open: (ownerId, provider) => {
      const row = store.get(keyOf(ownerId, provider));
      return row === undefined
        ? undefined
        : openCredentialEnvelope(keyring, ownerId, provider, row.sealed);
    },
  };
}
