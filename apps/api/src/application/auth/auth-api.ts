import type { OAuthProviderClient } from "../../ports/oauth.js";
import type { EmailSender } from "../../ports/email.js";
import type { PasswordHasher } from "../../ports/password-hasher.js";
import type { Principal } from "../../ports/auth.js";
import type {
  AccountRecord,
  AuthStore,
  OAuthProviderName,
  PersonalTokenRecord,
  PersonalScope,
  SessionRecord,
} from "../../ports/auth-store.js";
import type { FailureTracker } from "./lockout.js";
import type { PasswordIssue } from "./password-policy.js";

/** Stable reasons for failures that map to HTTP problems. Messages never carry secrets. */
export type AuthFailureCode = "session-required" | "not-found";

export class AuthFailure extends Error {
  constructor(readonly code: AuthFailureCode) {
    super(code);
    this.name = "AuthFailure";
  }
}

export type SignupResult =
  | { readonly kind: "accepted" }
  | { readonly kind: "weak-password"; readonly issues: readonly PasswordIssue[] };

export type LoginResult =
  | {
      readonly kind: "ok";
      readonly account: AccountRecord;
      readonly sessionToken: string;
      readonly sessionExpiresAt: Date;
    }
  | { readonly kind: "invalid" }
  | { readonly kind: "unverified" }
  | { readonly kind: "locked"; readonly retryAfterSeconds: number };

export type ResetResult =
  | { readonly kind: "ok" }
  | { readonly kind: "invalid-token" }
  | { readonly kind: "weak-password"; readonly issues: readonly PasswordIssue[] };

export type OAuthFinishResult =
  | {
      readonly kind: "ok";
      readonly sessionToken: string;
      readonly sessionExpiresAt: Date;
      readonly next: string;
    }
  | { readonly kind: "failed"; readonly reason: string };

export interface SessionListing {
  readonly session: SessionRecord;
  readonly current: boolean;
}

export interface CreatedPersonalToken {
  readonly record: PersonalTokenRecord;
  /** Plaintext secret, returned once. Only its SHA-256 is stored. */
  readonly token: string;
}

export interface SignupInput {
  readonly email: string;
  readonly password: string;
  readonly displayName?: string | undefined;
}

export interface LoginInput {
  readonly email: string;
  readonly password: string;
  readonly ip: string | undefined;
  readonly userAgent: string | undefined;
}

export interface CreateTokenInput {
  readonly name: string;
  readonly scopes: readonly PersonalScope[];
  /** Lifetime in days (1 to 365). Defaults to the 90-day policy. */
  readonly expiresInDays?: number | undefined;
}

export interface OAuthCallbackInput {
  readonly provider: OAuthProviderName;
  readonly code: string | undefined;
  readonly state: string | undefined;
  /** Provider error code, for example `access_denied`. */
  readonly error: string | undefined;
  /** Sealed transaction cookie value, if the browser sent one. */
  readonly transactionCookie: string | undefined;
  readonly userAgent: string | undefined;
  readonly ip: string | undefined;
}

/** Everything the service needs from the composition root. Clock and secrets are injected for tests. */
export interface AuthServiceDeps {
  readonly store: AuthStore;
  readonly hasher: PasswordHasher;
  readonly email: EmailSender;
  readonly lockout: FailureTracker;
  readonly oauth: Partial<Record<OAuthProviderName, OAuthProviderClient>>;
  /** Public origin of the web app, used to build links in emails. */
  readonly webOrigin: string;
  /** Public base of the API (for example `http://localhost:8787/v1`), used for OAuth redirect URIs. */
  readonly apiBase: string;
  /** HMAC key for ip_hash and user_agent_hash fingerprints. */
  readonly fingerprintKey: string;
  /** HMAC key that seals the OAuth transaction cookie. */
  readonly oauthSealKey: string;
  readonly tenantId: string;
  readonly clock: () => Date;
  readonly newId: () => string;
}

/** Application surface used by the HTTP routes. Each method owns its authorization decision. */
export interface AuthApi {
  signup(input: SignupInput): Promise<SignupResult>;
  verifyEmail(token: string): Promise<boolean>;
  /** Mails a fresh verification link when the account exists and is unverified. Silent otherwise. */
  resendVerification(email: string): Promise<void>;
  login(input: LoginInput): Promise<LoginResult>;
  /** Session-only. Throws AuthFailure("session-required") for personal access tokens. */
  logout(principal: Principal): Promise<void>;
  /** Session-only. Revokes every browser session; personal access tokens are kept. */
  logoutAll(principal: Principal): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(token: string, password: string): Promise<ResetResult>;
  me(principal: Principal): Promise<AccountRecord | undefined>;
  /** Session-only. Lists browser sessions, most recently used first. */
  listSessions(principal: Principal): Promise<readonly SessionListing[]>;
  /** Session-only. Keeps the current session. */
  revokeOtherSessions(principal: Principal): Promise<void>;
  listTokens(principal: Principal): Promise<readonly PersonalTokenRecord[]>;
  /** Session-only. The plaintext token is returned once. */
  createToken(principal: Principal, input: CreateTokenInput): Promise<CreatedPersonalToken>;
  /** Session-only. Returns false when the token does not belong to the account. */
  revokeToken(principal: Principal, tokenId: string): Promise<boolean>;
  /** Returns undefined when the provider is not configured. */
  startOAuth(
    provider: OAuthProviderName,
    next: string | undefined,
  ): Promise<{ readonly redirectTo: string; readonly transactionCookie: string } | undefined>;
  finishOAuth(input: OAuthCallbackInput): Promise<OAuthFinishResult>;
  /** Resolves a raw `aps_` session token or `apt_` personal token. Undefined when invalid, expired or revoked. */
  resolvePrincipal(rawToken: string): Promise<Principal | undefined>;
}
