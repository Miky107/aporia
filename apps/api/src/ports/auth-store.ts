// Persistence port for accounts, credentials, sessions, personal access tokens and one-time tokens (ADR-037).
// Adapters receive only hashes and opaque ids: plaintext tokens never reach this layer.
// Pre-authentication lookups (by email, by session or token hash, by OAuth subject) must work without a user
// scope; adapters implement them through SECURITY DEFINER functions. Every other method runs inside a transaction
// that sets app.user_id, so row-level security applies.

export type OneTimePurpose = "verify_email" | "reset_password";
export type OAuthProviderName = "google" | "github";
export type PersonalScope = "read" | "write";

export interface Argon2Params {
  readonly m: number;
  readonly t: number;
  readonly p: number;
}

export interface AccountRecord {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string | null;
  readonly tenantId: string;
  readonly createdAt: Date;
}

export interface PasswordRecord {
  readonly userId: string;
  readonly algorithm: "argon2id";
  readonly params: Argon2Params;
  /** PHC-encoded argon2id hash (includes salt). */
  readonly hash: string;
}

export interface SessionRecord {
  readonly id: string;
  readonly userId: string;
  readonly createdAt: Date;
  readonly lastSeenAt: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
  readonly revokedAt: Date | null;
}

export interface NewSession {
  readonly id: string;
  readonly userId: string;
  readonly tokenHash: Uint8Array;
  readonly userAgentHash: Uint8Array | null;
  readonly ipHash: Uint8Array | null;
  readonly now: Date;
  readonly idleExpiresAt: Date;
  readonly absoluteExpiresAt: Date;
}

export interface PersonalTokenRecord {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly scopes: readonly PersonalScope[];
  readonly createdAt: Date;
  readonly lastUsedAt: Date | null;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

export interface NewPersonalToken {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly scopes: readonly PersonalScope[];
  readonly tokenHash: Uint8Array;
  readonly now: Date;
  readonly expiresAt: Date;
}

export interface AuthStore {
  // Pre-authentication lookups (definer functions, no user scope needed).
  findAccountByEmail(email: string): Promise<AccountRecord | undefined>;
  findAccountByOAuthSubject(
    provider: OAuthProviderName,
    subject: string,
  ): Promise<AccountRecord | undefined>;
  resolveSession(tokenHash: Uint8Array): Promise<SessionRecord | undefined>;
  resolvePersonalToken(tokenHash: Uint8Array): Promise<PersonalTokenRecord | undefined>;
  /** Atomically marks an unused, unexpired one-time token as consumed and returns its account id. */
  consumeOneTimeToken(
    tokenHash: Uint8Array,
    purpose: OneTimePurpose,
    now: Date,
  ): Promise<string | undefined>;

  // Accounts. createAccount returns undefined when the email is already taken (no error leaks to the caller).
  // OAuth-created accounts have no password and arrive with a provider-verified email (emailVerified = true).
  findAccountById(userId: string): Promise<AccountRecord | undefined>;
  createAccount(input: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string | null;
    readonly password: PasswordRecord | null;
    readonly emailVerified: boolean;
    readonly now: Date;
  }): Promise<AccountRecord | undefined>;
  markEmailVerified(userId: string, now: Date): Promise<void>;
  findPassword(userId: string): Promise<PasswordRecord | undefined>;
  setPassword(userId: string, password: PasswordRecord, now: Date): Promise<void>;
  linkOAuthIdentity(input: {
    readonly userId: string;
    readonly provider: OAuthProviderName;
    readonly subject: string;
    readonly email: string;
    readonly now: Date;
  }): Promise<void>;

  // One-time tokens. Issuing a new token of a purpose invalidates older unconsumed ones of that purpose.
  issueOneTimeToken(input: {
    readonly id: string;
    readonly userId: string;
    readonly purpose: OneTimePurpose;
    readonly tokenHash: Uint8Array;
    readonly now: Date;
    readonly expiresAt: Date;
  }): Promise<void>;

  // Browser sessions.
  createSession(session: NewSession): Promise<void>;
  listSessions(userId: string, now: Date): Promise<readonly SessionRecord[]>;
  /** Writes last_seen_at and extends the idle expiry for a batch of sessions (ADR-037 §2). */
  touchSessions(
    touches: readonly {
      readonly sessionId: string;
      readonly lastSeenAt: Date;
      readonly idleExpiresAt: Date;
    }[],
  ): Promise<void>;
  revokeSession(userId: string, sessionId: string, now: Date): Promise<void>;
  /** Revokes every active session of the account except `keepSessionId` (or every one when undefined). */
  revokeSessions(userId: string, now: Date, keepSessionId?: string): Promise<void>;

  // Personal access tokens.
  createPersonalToken(token: NewPersonalToken): Promise<PersonalTokenRecord>;
  listPersonalTokens(userId: string): Promise<readonly PersonalTokenRecord[]>;
  touchPersonalToken(tokenId: string, usedAt: Date): Promise<void>;
  revokePersonalToken(userId: string, tokenId: string, now: Date): Promise<boolean>;
  revokePersonalTokens(userId: string, now: Date): Promise<void>;

  /** Deletes every auth row of the account, including the account itself (ADR-025 erasure). */
  eraseAccount(userId: string): Promise<void>;
}
