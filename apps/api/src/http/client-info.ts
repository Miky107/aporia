// Client metadata for rate limiting, lockout and session fingerprints (ADR-041 decision b). The address is the socket peer
// unless that peer is a configured trusted proxy (APORIA_TRUSTED_PROXIES); only then are X-Forwarded-For and X-Real-IP read.
import type { Context, MiddlewareHandler } from "hono";
import { isIP } from "node:net";
import { NO_PROXY_TRUST, type ProxyTrust } from "../infrastructure/net/proxy-trust.js";
import type { AppEnv } from "./env.js";

export interface ClientInfo {
  readonly ip: string | undefined;
  readonly userAgent: string | undefined;
}

/** Stores the configured proxy list for this request. Mounted first, so every later middleware and route sees it. */
export function proxyTrustContext(trust: ProxyTrust): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    c.set("proxyTrust", trust);
    await next();
  };
}

/** The socket peer as Node reports it. Undefined under app.request() and in any runtime without a socket. */
function socketAddress(c: Context<AppEnv>): string | undefined {
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  const address = env?.incoming?.socket?.remoteAddress;
  return address === undefined || address === "" ? undefined : address;
}

/** X-Forwarded-For lists the client first and each proxy after it. Walking from the right skips the trusted hops. */
function forwardedClient(headerValue: string | undefined, trust: ProxyTrust): string | undefined {
  const hops = (headerValue ?? "")
    .split(",")
    .map((hop) => hop.trim())
    .filter((hop) => isIP(hop) !== 0);
  for (let index = hops.length - 1; index >= 0; index -= 1) {
    const hop = hops[index];
    if (hop !== undefined && !trust.isTrusted(hop)) return hop;
  }
  return hops[0];
}

/** The client behind a trusted peer: X-Forwarded-For first, then X-Real-IP when it is a valid address. */
function clientBehindProxy(c: Context<AppEnv>, trust: ProxyTrust): string | undefined {
  const realIp = c.req.header("x-real-ip")?.trim();
  return (
    forwardedClient(c.req.header("x-forwarded-for"), trust) ??
    (isIP(realIp ?? "") !== 0 ? realIp : undefined)
  );
}

export function clientInfo(c: Context<AppEnv>): ClientInfo {
  const peer = socketAddress(c);
  const trust = c.get("proxyTrust") ?? NO_PROXY_TRUST;
  const ip =
    peer !== undefined && trust.isTrusted(peer) ? (clientBehindProxy(c, trust) ?? peer) : peer;
  return {
    ip: ip || undefined,
    userAgent: c.req.header("user-agent") || undefined,
  };
}
