// OAuth PKCE sign-in for a BYOK provider (its `oauth` block in contracts/providers.yaml). The learner authorizes on the
// provider, comes back to the web settings page with `code` and the state it was issued, and the server exchanges the
// code and the PKCE verifier at the provider's token URL for the key the learner's own account pays for. The verifier
// never leaves the server, so a code injected into another learner's callback fails the PKCE check at the provider as
// well as the session-bound state check here.
import type { ProviderOAuth } from "@aporia/core/generated";
import type { Clock } from "../../ports/runtime.js";
import {
  OAUTH_TRANSACTION_TTL_MS,
  pkceChallenge,
  pkceVerifier,
  randomState,
} from "../auth/oauth-flow.js";

const EXCHANGE_TIMEOUT_MS = 15_000;
/** Open authorizations held at once; the oldest is dropped beyond it. Each expires after the TTL anyway. */
const MAX_PENDING = 10_000;

/** The signed-in session a pending authorization belongs to. */
export interface OAuthBinding {
  readonly userId: string;
  readonly sessionId: string;
}

/** The provider an authorization is for: its registry id and its OAuth block. */
export interface OAuthSubject {
  readonly providerId: string;
  readonly oauth: ProviderOAuth;
}

export interface OAuthAuthorization {
  readonly authorizeUrl: string;
  readonly state: string;
  readonly expiresAt: Date;
}

export type OAuthExchange =
  | { readonly ok: true; readonly key: string }
  | { readonly ok: false; readonly reason: "invalid_state" | "exchange_failed" };

export interface ProviderOAuthFlow {
  start(binding: OAuthBinding, subject: OAuthSubject): OAuthAuthorization;
  /**
   * Consumes the state (once, even on failure) and exchanges the code for the learner's key. The state must have been
   * issued to this session for this provider.
   */
  exchange(
    binding: OAuthBinding,
    providerId: string,
    code: string,
    state: string,
  ): Promise<OAuthExchange>;
}

export interface ProviderOAuthFlowDeps {
  /** Exact callback URL, allow-listed in configuration. */
  readonly callbackUrl: string;
  readonly fetch: typeof fetch;
  readonly clock: Clock;
  readonly ttlMs?: number;
}

interface Pending extends OAuthBinding {
  readonly providerId: string;
  readonly tokenUrl: string;
  readonly verifier: string;
  readonly expiresAtMs: number;
}

const INVALID_STATE: OAuthExchange = { ok: false, reason: "invalid_state" };
const EXCHANGE_FAILED: OAuthExchange = { ok: false, reason: "exchange_failed" };

/** `callback_url` is the parameter OpenRouter documents; the providers with an oauth block share it. */
function authorizeUrl(
  oauth: ProviderOAuth,
  callbackUrl: string,
  challenge: string,
  state: string,
): string {
  const url = new URL(oauth.authorizeUrl);
  url.searchParams.set("callback_url", callbackUrl);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);
  if (oauth.scopes.length > 0) url.searchParams.set("scope", oauth.scopes.join(" "));
  return url.toString();
}

/** The `minted_key` exchange returns `key`. Bearer providers are refused by the registry until their flow exists. */
function keyOf(body: unknown): string | undefined {
  if (typeof body !== "object" || body === null || !("key" in body)) return undefined;
  return typeof body.key === "string" && body.key.length > 0 ? body.key : undefined;
}

async function requestKey(
  deps: ProviderOAuthFlowDeps,
  tokenUrl: string,
  code: string,
  verifier: string,
): Promise<OAuthExchange> {
  try {
    const response = await deps.fetch(tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: "S256" }),
      signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS),
    });
    if (!response.ok) return EXCHANGE_FAILED;
    const key = keyOf(await response.json());
    return key === undefined ? EXCHANGE_FAILED : { ok: true, key };
  } catch {
    return EXCHANGE_FAILED;
  }
}

/**
 * Pending authorizations live in this process for ten minutes, keyed by state and bound to the session and provider
 * that started them. A second instance behind a load balancer would not see them; sticky sessions or a shared store
 * are needed there.
 */
export function createProviderOAuthFlow(deps: ProviderOAuthFlowDeps): ProviderOAuthFlow {
  const pending = new Map<string, Pending>();
  const ttlMs = deps.ttlMs ?? OAUTH_TRANSACTION_TTL_MS;
  const sweep = (nowMs: number): void => {
    for (const [state, entry] of pending) if (entry.expiresAtMs <= nowMs) pending.delete(state);
    const oldest = pending.keys().next();
    if (pending.size >= MAX_PENDING && oldest.done !== true) pending.delete(oldest.value);
  };
  const take = (binding: OAuthBinding, providerId: string, state: string): Pending | undefined => {
    const entry = pending.get(state);
    pending.delete(state);
    const valid =
      entry !== undefined &&
      entry.expiresAtMs > deps.clock.now().getTime() &&
      entry.userId === binding.userId &&
      entry.sessionId === binding.sessionId &&
      entry.providerId === providerId;
    return valid ? entry : undefined;
  };
  return {
    start: (binding, subject) => {
      const nowMs = deps.clock.now().getTime();
      sweep(nowMs);
      const state = randomState();
      const verifier = pkceVerifier();
      const expiresAtMs = nowMs + ttlMs;
      pending.set(state, {
        ...binding,
        providerId: subject.providerId,
        tokenUrl: subject.oauth.tokenUrl,
        verifier,
        expiresAtMs,
      });
      return {
        authorizeUrl: authorizeUrl(subject.oauth, deps.callbackUrl, pkceChallenge(verifier), state),
        state,
        expiresAt: new Date(expiresAtMs),
      };
    },
    exchange: async (binding, providerId, code, state) => {
      const entry = take(binding, providerId, state);
      return entry === undefined
        ? INVALID_STATE
        : requestKey(deps, entry.tokenUrl, code, entry.verifier);
    },
  };
}
