import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import type { Logger, Tracer } from "../../ports/observability.js";
import type { AppEnv } from "../env.js";

export interface RequestContextDeps {
  readonly logger: Logger;
  readonly tracer: Tracer;
}

/** Assigns a request id, wraps the request in a span, and writes one structured log line per request. */
export function requestContext(deps: RequestContextDeps): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const requestId = randomUUID();
    const method = c.req.method;
    const path = c.req.path;
    c.set("requestId", requestId);
    const started = performance.now();
    await deps.tracer.withSpan("http.request", { "http.method": method, "http.target": path, requestId }, async (span) => {
      await next();
      c.res.headers.set("x-request-id", requestId);
      span.setAttribute("http.status_code", c.res.status);
    });
    deps.logger.info(
      { requestId, method, path, status: c.res.status, durationMs: Math.round(performance.now() - started) },
      "http.request",
    );
  };
}
