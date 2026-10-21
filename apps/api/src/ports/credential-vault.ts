import type { ProviderAuthMethod } from "@aporia/core/generated";

/** Outcome of the last connection test. `untested` until the user runs one; a new key resets it. */
export const CREDENTIAL_STATUSES = [
  "untested",
  "ok",
  "auth_error",
  "model_not_found",
  "quota",
  "network",
  "error",
] as const;
export type CredentialStatus = (typeof CREDENTIAL_STATUSES)[number];

export const MODEL_TIERS = ["economy", "intermediate", "advanced"] as const;
export type ModelTier = (typeof MODEL_TIERS)[number];

/** The user's model per tier for one provider. A missing tier uses the models.yaml default. */
export type TierModels = Readonly<Partial<Record<ModelTier, string>>>;

export interface ProviderCredential {
  readonly provider: string;
  readonly apiKey: string;
  readonly baseUrl: string | undefined;
  /** How the key was obtained: pasted (`api_key`), signed in (`oauth_pkce`), or no key (`none`). Defaults to `api_key`. */
  readonly auth?: ProviderAuthMethod;
}

/** A credential with its settings. Holds the plaintext key: server-side callers only, never an HTTP response. */
export interface StoredCredential extends ProviderCredential {
  readonly auth: ProviderAuthMethod;
  readonly status: CredentialStatus;
  readonly models: TierModels;
  readonly createdAt: Date;
  readonly validatedAt: Date | undefined;
}

export interface CredentialUpdate {
  readonly status?: CredentialStatus;
  readonly validatedAt?: Date;
  readonly models?: TierModels;
}

/**
 * Bring-your-own-key credentials, sealed at rest. A put keeps the provider's model picks and resets the test status.
 * `list` opens the envelopes for server-side routing and masking; the key itself never leaves through the api.
 */
export interface CredentialVault {
  put(ownerId: string, credential: ProviderCredential): Promise<void>;
  list(ownerId: string): Promise<readonly StoredCredential[]>;
  /** False when the owner has no credential for that provider. */
  update(ownerId: string, provider: string, change: CredentialUpdate): Promise<boolean>;
  /** False when there was nothing to delete. */
  remove(ownerId: string, provider: string): Promise<boolean>;
}
