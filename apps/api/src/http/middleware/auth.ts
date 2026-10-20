import type { MiddlewareHandler } from "hono";
import type { TokenVerifier } from "../../ports/auth.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/iu;
const CHALLENGE = { "www-authenticate": 'Bearer realm="aporia"' } as const;

function unauthorized(message: string): HttpProblem {
  return new HttpProblem({ status: 401, code: "unauthorized", title: "Unauthorized" }, message, [], CHALLENGE);
}

/** Verifies the bearer token and publishes the learner identity. Verifier errors are never echoed to the client. */
export function bearerAuth(verifier: TokenVerifier): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = BEARER_PATTERN.exec(c.req.header("authorization") ?? "")?.[1];
    if (token === undefined) throw unauthorized("A bearer token is required");
    const identity = await verifier.verify(token).catch(() => {
      throw unauthorized("The bearer token is invalid or expired");
    });
    c.set("userId", identity.userId);
    c.set("tenant", identity.tenant);
    await next();
  };
}
