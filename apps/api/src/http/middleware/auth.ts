import type { MiddlewareHandler } from "hono";
import type { TokenVerifier } from "../../ports/auth.js";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

const BEARER_PATTERN = /^Bearer\s+(\S+)$/iu;
const CHALLENGE = { "www-authenticate": 'Bearer realm="aporia"' } as const;

export interface TokenSources {
  /** Raw Authorization header, if the request sent one. */
  readonly authorization: string | undefined;
  /** Raw `access_token` query parameter (RFC 6750 section 2.3), for clients that cannot set headers such as EventSource. */
  readonly accessToken: string | undefined;
}

/**
 * Picks the bearer token. The query parameter is a fallback only: when an Authorization header is present it alone
 * decides, so a malformed header is rejected rather than rescued by a query token.
 */
export function extractBearerToken(sources: TokenSources): string | undefined {
  if (sources.authorization !== undefined) {
    return BEARER_PATTERN.exec(sources.authorization)?.[1];
  }
  return sources.accessToken === "" ? undefined : sources.accessToken;
}

function unauthorized(message: string): HttpProblem {
  return new HttpProblem({ status: 401, code: "unauthorized", title: "Unauthorized" }, message, [], CHALLENGE);
}

/** Verifies the bearer token and publishes the learner identity. Verifier errors are never echoed to the client. */
export function bearerAuth(verifier: TokenVerifier): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = extractBearerToken({
      authorization: c.req.header("authorization"),
      accessToken: c.req.query("access_token"),
    });
    if (token === undefined) throw unauthorized("A bearer token is required");
    const identity = await verifier.verify(token).catch(() => {
      throw unauthorized("The bearer token is invalid or expired");
    });
    c.set("userId", identity.userId);
    c.set("tenant", identity.tenant);
    await next();
  };
}
