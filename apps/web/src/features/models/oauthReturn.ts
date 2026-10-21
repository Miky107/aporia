// The OAuth PKCE round trip from the browser's side, for any provider whose registry entry offers oauth_pkce
// (see providers.ts). The provider sends the learner back to /settings with `code` (OpenRouter promises only that
// parameter), so the provider and the state the server issued are kept in this tab's sessionStorage and sent back with
// the code. The server still checks that state against the signed-in session; this only carries it.
import type { ProviderId } from "./api";
import { oauthProvider } from "./providers";

const PENDING_KEY = "aporia.oauth.pending";

export type StateStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export type OAuthReturn =
  | { readonly kind: "none" }
  /** A code arrived but this tab started no authorization, or the provider echoed a different state. */
  | { readonly kind: "stale" }
  | {
      readonly kind: "callback";
      readonly provider: ProviderId;
      readonly code: string;
      readonly state: string;
    };

interface Pending {
  readonly provider: ProviderId;
  readonly state: string;
}

const NONE: OAuthReturn = { kind: "none" };
const STALE: OAuthReturn = { kind: "stale" };

export function rememberOAuthStart(provider: ProviderId, state: string, storage: StateStore): void {
  storage.setItem(PENDING_KEY, JSON.stringify({ provider, state }));
}

/** The kept start, or null when there is none or it does not name a provider that offers OAuth sign-in. */
function parsePending(raw: string | null): Pending | null {
  if (raw === null) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const { provider, state } = value as Record<string, unknown>;
    const known = typeof provider === "string" ? oauthProvider(provider) : undefined;
    return known !== undefined && typeof state === "string" ? { provider: known, state } : null;
  } catch {
    return null;
  }
}

/** Reads the return once: the kept start is removed, so a reload or a second read cannot replay it. */
export function readOAuthReturn(href: string, storage: StateStore): OAuthReturn {
  const params = new URL(href).searchParams;
  const code = params.get("code");
  if (code === null || code === "") {
    return NONE;
  }
  const pending = parsePending(storage.getItem(PENDING_KEY));
  storage.removeItem(PENDING_KEY);
  const echoed = params.get("state");
  if (pending === null || (echoed !== null && echoed !== pending.state)) {
    return STALE;
  }
  return { kind: "callback", provider: pending.provider, code, state: pending.state };
}

/** The same address without the OAuth parameters, so the code does not linger in the address bar or history. */
export function withoutOAuthParams(href: string): string {
  const url = new URL(href);
  url.searchParams.delete("code");
  url.searchParams.delete("state");
  return url.pathname + url.search + url.hash;
}
