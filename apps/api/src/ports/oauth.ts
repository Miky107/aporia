// Port for external OAuth/OIDC identity providers (ADR-037 §6). Adapters return only the claims Aporia needs;
// provider tokens never leave the infrastructure layer.
import type { OAuthProviderName } from "./auth-store.js";

export interface OAuthAuthorizeInput {
  readonly state: string;
  readonly nonce: string;
  readonly codeChallenge: string;
  readonly redirectUri: string;
}

export interface OAuthExchangeInput {
  readonly code: string;
  readonly codeVerifier: string;
  readonly nonce: string;
  readonly redirectUri: string;
}

export interface OAuthIdentityClaims {
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly displayName: string | null;
}

export interface OAuthProviderClient {
  readonly name: OAuthProviderName;
  authorizationUrl(input: OAuthAuthorizeInput): string;
  exchangeCode(input: OAuthExchangeInput): Promise<OAuthIdentityClaims>;
}

const EXCHANGE_ERROR_MESSAGES: Record<OAuthExchangeError["reason"], string> = {
  "exchange-failed": "OAuth code exchange failed",
  "invalid-id-token": "OAuth ID token failed validation",
  "email-unavailable": "OAuth provider did not return a usable email address",
};

/** Fixed messages only: upstream bodies, codes and tokens are never copied into the error. */
export class OAuthExchangeError extends Error {
  readonly reason: "exchange-failed" | "invalid-id-token" | "email-unavailable";

  constructor(reason: "exchange-failed" | "invalid-id-token" | "email-unavailable") {
    super(EXCHANGE_ERROR_MESSAGES[reason]);
    this.name = "OAuthExchangeError";
    this.reason = reason;
  }
}
