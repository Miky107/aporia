// Strict Origin/Referer check for state-changing requests (ADR-037 section 2). Bearer requests are not ambient
// credentials, so they skip the check; every other unsafe request must come from an allowed origin.
import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../env.js";
import { HttpProblem } from "../problem.js";

const SAFE_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

/** The request's origin from the Origin header, falling back to the Referer. Undefined when neither is usable. */
export function requestOrigin(
  origin: string | undefined,
  referer: string | undefined,
): string | undefined {
  if (origin !== undefined) return origin;
  if (referer === undefined) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}

export function csrfOriginGuard(allowedOrigins: readonly string[]): MiddlewareHandler<AppEnv> {
  const allowed = new Set(allowedOrigins);
  return async (c, next) => {
    if (SAFE_METHODS.has(c.req.method) || c.req.header("authorization") !== undefined)
      return next();
    const origin = requestOrigin(c.req.header("origin"), c.req.header("referer"));
    if (origin === undefined || !allowed.has(origin)) {
      throw new HttpProblem(
        { status: 403, code: "csrf-origin-rejected", title: "Origin not allowed" },
        "This request must come from an allowed origin",
      );
    }
    await next();
  };
}
