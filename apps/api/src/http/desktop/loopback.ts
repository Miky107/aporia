// Desktop profile (ADR-046): one local learner, no sign-in. The sidecar binds 127.0.0.1 and accepts only the per-launch
// bearer token. Host validation stops DNS rebinding from a web page; CORS admits only the Tauri webview origins.
import { createHash, timingSafeEqual } from "node:crypto";
import { cors } from "hono/cors";
import type { MiddlewareHandler } from "hono";
import { LOCAL_PRINCIPAL } from "../../application/auth/local-user.js";
import { unauthorized } from "../access.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

/** Webview origins of Tauri v2 (macOS and Linux use tauri://localhost, Windows uses http://tauri.localhost). */
export const DESKTOP_ORIGINS: readonly string[] = ["tauri://localhost", "http://tauri.localhost"];

/** 127.0.0.1 or localhost, with an optional port. Anything else (a rebound name, an IPv6 literal, none) is refused. */
const LOOPBACK_HOST = /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/iu;
const BEARER = /^Bearer\s+(\S+)$/iu;

export interface DesktopGuards {
  readonly host: MiddlewareHandler<AppEnv>;
  readonly cors: MiddlewareHandler;
  readonly auth: MiddlewareHandler<AppEnv>;
}

/** Refuses any request whose Host header is not a loopback name. Runs before everything else, /health included. */
export function loopbackHostGuard(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!LOOPBACK_HOST.test(c.req.header("host") ?? "")) {
      throw new HttpProblem(
        { status: 403, code: "forbidden-host", title: "Forbidden" },
        "Only loopback hosts may call the local API",
      );
    }
    await next();
  };
}

/** SHA-256 first, so both sides of the comparison have the same length and timingSafeEqual cannot leak it. */
function digestOf(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Accepts `Authorization: Bearer <token>` only; any other credential, cookie included, is ignored and gets 401. */
export function loopbackBearerAuth(token: string): MiddlewareHandler<AppEnv> {
  const expected = digestOf(token);
  return async (c, next) => {
    const presented = BEARER.exec(c.req.header("authorization") ?? "")?.[1];
    if (presented === undefined || !timingSafeEqual(digestOf(presented), expected)) {
      throw unauthorized("Missing or invalid loopback token");
    }
    c.set("principal", LOCAL_PRINCIPAL);
    await next();
  };
}

/**
 * Allows the Tauri webview origins to call the API. No credentials: the bearer header is sent explicitly.
 * `devOrigins` is the dev server a debug build loads the webview from; release builds pass none.
 */
export function loopbackCors(devOrigins: readonly string[] = []): MiddlewareHandler {
  const allowed = new Set([...DESKTOP_ORIGINS, ...devOrigins]);
  return cors({
    origin: (origin) => (allowed.has(origin) ? origin : undefined),
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  });
}

export function desktopGuards(
  loopbackToken: string,
  devOrigins: readonly string[] = [],
): DesktopGuards {
  return {
    host: loopbackHostGuard(),
    cors: loopbackCors(devOrigins),
    auth: loopbackBearerAuth(loopbackToken),
  };
}
