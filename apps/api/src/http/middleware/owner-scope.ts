import type { MiddlewareHandler } from "hono";
import { runAsOwner } from "../../application/byok/owner-scope.js";
import type { AppEnv } from "../env.js";

/**
 * Runs the rest of a signed-in request, and any work it starts, in its principal's owner scope, so model tasks route
 * through that learner's own keys (BYOK). Anonymous requests run unscoped.
 */
export function ownerScope(): MiddlewareHandler<AppEnv> {
  return (c, next) => {
    const principal = c.get("principal");
    return principal === undefined ? next() : runAsOwner(principal.userId, next);
  };
}
