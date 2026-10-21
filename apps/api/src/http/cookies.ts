// Cookie names and Set-Cookie builders (ADR-037 section 2). The secure policy uses the __Host- prefix: Secure, Path=/,
// no Domain. The loopback policy exists only because WebKit drops Secure cookies over plain http://localhost; it is
// chosen solely in development for a loopback web origin (see cookiePolicyFor).
import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { OAUTH_TRANSACTION_TTL_MS } from "../application/auth/oauth-flow.js";

export const SESSION_COOKIE = "__Host-aporia_session";
export const OAUTH_COOKIE = "__Host-aporia_oauth";

const SECURE_ATTRIBUTES = "Path=/; HttpOnly; Secure; SameSite=Lax";
const LOOPBACK_ATTRIBUTES = "Path=/; HttpOnly; SameSite=Lax";
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export interface CookiePolicy {
  readonly sessionName: string;
  readonly oauthName: string;
  session(token: string, expiresAt: Date, now: Date): string;
  oauth(sealed: string): string;
  /** Expires a cookie at once. The same attributes must be sent so the browser matches the cookie. */
  clear(name: string): string;
}

function maxAgeSeconds(expiresAt: Date, now: Date): number {
  return Math.max(0, Math.floor((expiresAt.getTime() - now.getTime()) / 1000));
}

function buildPolicy(sessionName: string, oauthName: string, attributes: string): CookiePolicy {
  return {
    sessionName,
    oauthName,
    session: (token, expiresAt, now) =>
      `${sessionName}=${token}; ${attributes}; Max-Age=${String(maxAgeSeconds(expiresAt, now))}`,
    oauth: (sealed) =>
      `${oauthName}=${sealed}; ${attributes}; Max-Age=${String(Math.floor(OAUTH_TRANSACTION_TTL_MS / 1000))}`,
    clear: (name) => `${name}=; ${attributes}; Max-Age=0`,
  };
}

export const SECURE_COOKIES: CookiePolicy = buildPolicy(
  SESSION_COOKIE,
  OAUTH_COOKIE,
  SECURE_ATTRIBUTES,
);
const LOOPBACK_COOKIES: CookiePolicy = buildPolicy(
  "aporia_session",
  "aporia_oauth",
  LOOPBACK_ATTRIBUTES,
);

/** Secure unless both: NODE_ENV is development, and the web origin is plain http on a loopback host. */
export function cookiePolicyFor(input: { development: boolean; webOrigin: string }): CookiePolicy {
  if (!input.development) return SECURE_COOKIES;
  const origin = new URL(input.webOrigin);
  const loopbackHttp = origin.protocol === "http:" && LOOPBACK_HOSTS.has(origin.hostname);
  return loopbackHttp ? LOOPBACK_COOKIES : SECURE_COOKIES;
}

export function sessionCookie(token: string, expiresAt: Date, now: Date): string {
  return SECURE_COOKIES.session(token, expiresAt, now);
}

export function oauthCookie(sealed: string): string {
  return SECURE_COOKIES.oauth(sealed);
}

export function clearCookie(name: string): string {
  return SECURE_COOKIES.clear(name);
}

export function readCookie(c: Context, name: string): string | undefined {
  return getCookie(c, name);
}
