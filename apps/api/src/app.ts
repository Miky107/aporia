import { Hono } from "hono";
import type { AppServices } from "./application/services.js";
import type { TokenVerifier } from "./ports/auth.js";
import type { Logger, Tracer } from "./ports/observability.js";
import type { RateLimitStore } from "./ports/rate-limit.js";
import type { Clock } from "./ports/runtime.js";
import type { SessionStreams } from "./ports/session-stream.js";
import type { AppEnv } from "./http/env.js";
import { bearerAuth } from "./http/middleware/auth.js";
import { bodyLimit } from "./http/middleware/body-limit.js";
import { registerErrorHandling } from "./http/middleware/errors.js";
import { rateLimit, type NamedBucket } from "./http/middleware/rate-limit.js";
import { requestContext } from "./http/middleware/request-context.js";
import { API_BASE_PATH, toHonoPath } from "./http/route.js";
import { buildRoutes } from "./http/routes/index.js";
import { sessionStreamHandler } from "./http/sse/stream-route.js";
import type { StreamSlots } from "./http/sse/stream-slots.js";

export interface AppDeps {
  readonly services: AppServices;
  readonly streams: SessionStreams;
  readonly slots: StreamSlots;
  readonly verifier: TokenVerifier;
  readonly limiter: RateLimitStore;
  readonly buckets: readonly NamedBucket[];
  readonly maxBodyBytes: number;
  readonly heartbeatMs: number;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly tracer: Tracer;
}

/**
 * Builds the HTTP app. Order matters: request context, body cap, then auth, so the cap protects the verifier and
 * rate limiting is keyed by the verified learner. The long-lived stream is limited by its slot cap, not by buckets.
 */
export function createApp(deps: AppDeps): Hono<AppEnv> {
  const api = new Hono<AppEnv>();
  api.use("*", requestContext({ logger: deps.logger, tracer: deps.tracer }));
  api.use("*", bodyLimit(deps.maxBodyBytes));
  api.use("*", bearerAuth(deps.verifier));
  api.get(
    "/sessions/:sessionId/stream",
    sessionStreamHandler({ streams: deps.streams, sessions: deps.services.sessions, slots: deps.slots, clock: deps.clock, heartbeatMs: deps.heartbeatMs }),
  );
  const limited = rateLimit({ store: deps.limiter, buckets: deps.buckets });
  for (const route of buildRoutes(deps.services)) {
    api.on(route.method.toUpperCase(), toHonoPath(route.path), limited, route.handle);
  }

  const app = new Hono<AppEnv>();
  app.route(API_BASE_PATH, api);
  registerErrorHandling(app, deps.logger);
  return app;
}
