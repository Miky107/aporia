import { Hono } from "hono";
import { createServices } from "./application/services.js";
import type { Logger, Tracer } from "./ports/observability.js";
import type { Ports } from "./ports/runtime.js";
import type { AppEnv } from "./http/env.js";
import { registerErrorHandling } from "./http/middleware/errors.js";
import { bearerAuth } from "./http/middleware/auth.js";
import { requestContext } from "./http/middleware/request-context.js";
import { API_BASE_PATH, toHonoPath } from "./http/route.js";
import { buildRoutes } from "./http/routes/index.js";
import { createStreamHub } from "./http/sse/hub.js";
import { sessionStreamHandler } from "./http/sse/stream-route.js";

export const DEFAULT_HEARTBEAT_MS = 15_000;
export const STREAM_BUFFER_CAPACITY = 1024;

export interface AppDeps {
  readonly ports: Ports;
  readonly logger: Logger;
  readonly tracer: Tracer;
  readonly heartbeatMs?: number | undefined;
}

/** Builds the HTTP app. Every /v1 route requires a bearer token; the stream route is part of the same table. */
export function createApp(deps: AppDeps): Hono<AppEnv> {
  const services = createServices({ ports: deps.ports, tracer: deps.tracer });
  const hub = createStreamHub({ bus: deps.ports.bus, capacity: STREAM_BUFFER_CAPACITY });

  const api = new Hono<AppEnv>();
  api.use("*", requestContext({ logger: deps.logger, tracer: deps.tracer }));
  api.use("*", bearerAuth);
  api.get(
    "/sessions/:sessionId/stream",
    sessionStreamHandler({
      hub,
      sessions: services.sessions,
      heartbeatMs: deps.heartbeatMs ?? DEFAULT_HEARTBEAT_MS,
    }),
  );
  for (const route of buildRoutes(services)) {
    api.on(route.method.toUpperCase(), toHonoPath(route.path), route.handle);
  }

  const app = new Hono<AppEnv>();
  app.route(API_BASE_PATH, api);
  registerErrorHandling(app, deps.logger);
  return app;
}
