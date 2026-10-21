import { randomUUID } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import { OWNER_ATTRIBUTE } from "../../adapters/otel/consent-gated-exporter.js";
import { shortHash } from "../../adapters/system/telemetry-keys.js";
import type { Logger, Tracer } from "../../ports/observability.js";
import type { AppEnv } from "../env.js";

const UNMATCHED_ROUTE = "unmatched";

/**
 * The route template (`/v1/sessions/:sessionId/turns`), never the raw path: the raw path carries ids.
 * Without a matching route Hono reports the catch-all middleware pattern (`/v1/*`), which is named as unmatched.
 */
function routeOf(c: Context<AppEnv>): string {
  const route = routePath(c);
  return route.includes("*") ? UNMATCHED_ROUTE : route;
}

export interface RequestContextDeps {
  readonly logger: Logger;
  readonly tracer: Tracer;
}

/**
 * Assigns a request id, wraps the request in a span, and writes one structured log line per request.
 * The span carries the route template and a hash of the request id, never the raw path or id.
 */
export function requestContext(deps: RequestContextDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const requestId = randomUUID();
    const method = c.req.method;
    const path = c.req.path;
    c.set("requestId", requestId);
    const started = performance.now();
    const attributes = { "http.method": method, "aporia.request_hash": shortHash(requestId) };
    await deps.tracer.withSpan("http.request", attributes, async (span) => {
      await next();
      c.res.headers.set("x-request-id", requestId);
      // The principal is published by the downstream auth middleware, so the owner is known only once next() has run.
      const owner = c.get("principal")?.userId;
      if (owner !== undefined && owner.length > 0) span.setAttribute(OWNER_ATTRIBUTE, owner);
      span.setAttribute("http.route", routeOf(c));
      span.setAttribute("http.status_code", c.res.status);
    });
    deps.logger.info(
      {
        requestId,
        method,
        path,
        status: c.res.status,
        durationMs: Math.round(performance.now() - started),
      },
      "http.request",
    );
  };
}
