// OAuth sign-in and sign-up with Google and GitHub (ADR-037 section 6). The provider only vouches for an email address:
// linking to an existing local account requires that the local address is already verified.
import type { AccountRecord, OAuthProviderName } from "../../ports/auth-store.js";
import type { OAuthIdentityClaims, OAuthProviderClient } from "../../ports/oauth.js";
import { OAuthExchangeError } from "../../ports/oauth.js";
import type {
  AuthApi,
  AuthServiceDeps,
  OAuthCallbackInput,
  OAuthFinishResult,
} from "./auth-api.js";
import {
  type OAuthTransaction,
  openTransaction,
  sealTransaction,
  startTransaction,
} from "./oauth-flow.js";
import { normalizeEmail, openSession } from "./shared.js";
import { safeEqual } from "./tokens.js";

type OAuthOps = Pick<AuthApi, "startOAuth" | "finishOAuth">;

interface VerifiedCallback {
  readonly transaction: OAuthTransaction;
  readonly claims: OAuthIdentityClaims;
}

function callbackUrl(deps: AuthServiceDeps, provider: OAuthProviderName): string {
  return `${deps.apiBase}/auth/oauth/${provider}/callback`;
}

function startOAuthFlow(
  deps: AuthServiceDeps,
  provider: OAuthProviderName,
  next: string | undefined,
): { readonly redirectTo: string; readonly transactionCookie: string } | undefined {
  const client = deps.oauth[provider];
  if (client === undefined) return undefined;
  const { transaction, codeChallenge } = startTransaction(provider, next, deps.clock().getTime());
  const redirectTo = client.authorizationUrl({
    state: transaction.state,
    nonce: transaction.nonce,
    codeChallenge,
    redirectUri: callbackUrl(deps, provider),
  });
  return { redirectTo, transactionCookie: sealTransaction(transaction, deps.oauthSealKey) };
}

/** Exchanges the code. Provider failures collapse into a stable reason; upstream details are never surfaced. */
async function exchange(
  client: OAuthProviderClient,
  transaction: OAuthTransaction,
  code: string,
  redirectUri: string,
): Promise<OAuthIdentityClaims | string> {
  try {
    return await client.exchangeCode({
      code,
      codeVerifier: transaction.codeVerifier,
      nonce: transaction.nonce,
      redirectUri,
    });
  } catch (error) {
    return error instanceof OAuthExchangeError ? error.reason : "exchange-failed";
  }
}

async function verifyCallback(
  deps: AuthServiceDeps,
  input: OAuthCallbackInput,
  nowMs: number,
): Promise<VerifiedCallback | string> {
  if (input.error !== undefined) return "provider-denied";
  const client = deps.oauth[input.provider];
  if (client === undefined) return "not-configured";
  const transaction = openTransaction(input.transactionCookie, deps.oauthSealKey, nowMs);
  if (transaction === undefined || transaction.provider !== input.provider)
    return "invalid-transaction";
  if (input.state === undefined || !safeEqual(input.state, transaction.state))
    return "state-mismatch";
  if (input.code === undefined) return "missing-code";
  const claims = await exchange(client, transaction, input.code, callbackUrl(deps, input.provider));
  if (typeof claims === "string") return claims;
  return claims.emailVerified ? { transaction, claims } : "email-unverified";
}

/** A verified provider identity that has no local account yet, with the normalized email it vouches for. */
interface NewOAuthIdentity {
  readonly provider: OAuthProviderName;
  readonly claims: OAuthIdentityClaims;
  readonly email: string;
  readonly now: Date;
}

async function createOAuthAccount(
  deps: AuthServiceDeps,
  identity: NewOAuthIdentity,
): Promise<AccountRecord | string> {
  const { provider, claims, email, now } = identity;
  const id = deps.newId();
  const created = await deps.store.createAccount({
    id,
    email,
    displayName: claims.displayName,
    password: null,
    emailVerified: true,
    now,
  });
  if (created === undefined) return "account-conflict";
  await deps.store.linkOAuthIdentity({
    userId: created.id,
    provider,
    subject: claims.subject,
    email,
    now,
  });
  return created;
}

/** Signs in the linked account, or links a verified local account by email, or creates a verified account. */
async function accountFor(
  deps: AuthServiceDeps,
  provider: OAuthProviderName,
  claims: OAuthIdentityClaims,
  now: Date,
): Promise<AccountRecord | string> {
  const linked = await deps.store.findAccountByOAuthSubject(provider, claims.subject);
  if (linked !== undefined) return linked;
  const email = normalizeEmail(claims.email);
  const existing = await deps.store.findAccountByEmail(email);
  if (existing === undefined) return createOAuthAccount(deps, { provider, claims, email, now });
  if (!existing.emailVerified) return "account-unverified";
  await deps.store.linkOAuthIdentity({
    userId: existing.id,
    provider,
    subject: claims.subject,
    email,
    now,
  });
  return existing;
}

async function finishOAuth(
  deps: AuthServiceDeps,
  input: OAuthCallbackInput,
): Promise<OAuthFinishResult> {
  const now = deps.clock();
  const verified = await verifyCallback(deps, input, now.getTime());
  if (typeof verified === "string") return { kind: "failed", reason: verified };
  const account = await accountFor(deps, input.provider, verified.claims, now);
  if (typeof account === "string") return { kind: "failed", reason: account };
  const session = await openSession(
    deps,
    account.id,
    { ip: input.ip, userAgent: input.userAgent },
    now,
  );
  return {
    kind: "ok",
    sessionToken: session.token,
    sessionExpiresAt: session.absoluteExpiresAt,
    next: verified.transaction.next,
  };
}

export function oauthOps(deps: AuthServiceDeps): OAuthOps {
  return {
    startOAuth: (provider, next) => Promise.resolve(startOAuthFlow(deps, provider, next)),
    finishOAuth: (input) => finishOAuth(deps, input),
  };
}
