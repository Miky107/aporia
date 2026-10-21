// Access control for routes. Every route is `principal` unless it opts into `public`. Public routes still see the
// principal when one was presented, but never require it.
import type { Context } from "hono";
import type { Principal } from "../ports/auth.js";
import type { AppEnv } from "./env.js";
import { HttpProblem } from "./problem.js";

export type RouteAccess = "principal" | "public";

const CHALLENGE = { "www-authenticate": 'Bearer realm="aporia"' } as const;
const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD"]);

export function unauthorized(message = "Sign in to continue"): HttpProblem {
  return new HttpProblem(
    { status: 401, code: "unauthorized", title: "Unauthorized" },
    message,
    [],
    CHALLENGE,
  );
}

function insufficientScope(): HttpProblem {
  return new HttpProblem(
    { status: 403, code: "insufficient-scope", title: "Insufficient scope" },
    "This personal access token may not perform this action",
  );
}

/** Personal access tokens are read (GET, HEAD) or write (everything else). Browser sessions carry both. */
export function scopeAllows(principal: Principal, method: string): boolean {
  if (principal.credential === "session") return true;
  return principal.scopes.includes(READ_METHODS.has(method.toUpperCase()) ? "read" : "write");
}

/** Returns the principal or throws 401. Use for routes that must not run anonymously. */
export function requirePrincipal(c: Context<AppEnv>): Principal {
  const principal = c.get("principal");
  if (principal === undefined) throw unauthorized();
  if (!scopeAllows(principal, c.req.method)) throw insufficientScope();
  return principal;
}

/** Applies the route's access rule before any body or query parsing, so an anonymous caller always gets 401. */
export function enforceAccess(access: RouteAccess, c: Context<AppEnv>): Principal | undefined {
  return access === "public" ? c.get("principal") : requirePrincipal(c);
}
