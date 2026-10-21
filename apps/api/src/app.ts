import { Hono, type MiddlewareHandler } from "hono";
import type { AuthApi } from "./application/auth/auth-api.js";
import type { AppServices } from "./application/services.js";
import type { Logger, Tracer } from "./ports/observability.js";
import type { RateLimitStore } from "./ports/rate-limit.js";
import type { Clock } from "./ports/runtime.js";
import type { SessionStreams } from "./ports/session-stream.js";
import type { AppEnv } from "./http/env.js";
import { NO_PROXY_TRUST, type ProxyTrust } from "./infrastructure/net/proxy-trust.js";
import type { CookiePolicy } from "./http/cookies.js";
import { enforceAccess, type RouteAccess } from "./http/access.js";
import { proxyTrustContext } from "./http/client-info.js";
import { principalMiddleware } from "./http/middleware/auth.js";
import { ownerScope } from "./http/middleware/owner-scope.js";
import { bodyLimit } from "./http/middleware/body-limit.js";
import { csrfOriginGuard } from "./http/middleware/csrf.js";
import { registerErrorHandling } from "./http/middleware/errors.js";
import { clientKey, rateLimit, type NamedBucket } from "./http/middleware/rate-limit.js";
import { requestContext } from "./http/middleware/request-context.js";
import { API_BASE_PATH, toHonoPath, type RouteEntry } from "./http/route.js";
import { authRoutes, meRoute } from "./http/routes/auth.js";
import { authSessionRoutes } from "./http/routes/auth-sessions.js";
import { DEFAULT_HEALTH, healthHandler, type HealthInfo } from "./http/health.js";
import type { DesktopGuards } from "./http/desktop/loopback.js";
import { buildRoutes } from "./http/routes/index.js";
import { MATERIAL_UPLOAD_PATH } from "./http/routes/materials.js";
import { SPEECH_BODY_EXEMPT_PATHS } from "./http/routes/speech.js";
import { sessionStreamHandler } from "./http/sse/stream-route.js";
import type { StreamSlots } from "./http/sse/stream-slots.js";

export interface AppDeps {
  readonly services: AppServices;
  readonly streams: SessionStreams;
  readonly slots: StreamSlots;
  readonly auth: AuthApi;
  /** Public origin of the web app; OAuth returns the browser here. */
  readonly webOrigin: string;
  /** Session and OAuth cookie names and attributes. Defaults to the __Host- secure policy. */
  readonly cookies?: CookiePolicy | undefined;
  /** Origins allowed to send unsafe requests from a browser (ADR-037 CSRF guard). */
  readonly allowedOrigins: readonly string[];
  readonly limiter: RateLimitStore;
  /** Proxies whose X-Forwarded-For is honoured (APORIA_TRUSTED_PROXIES). Defaults to trusting none. */
  readonly proxyTrust?: ProxyTrust;
  /** Per-principal buckets for signed-in routes. */
  readonly buckets: readonly NamedBucket[];
  /** Per-client-address buckets for public routes (signup, login, reset, OAuth). Account lockout is separate. */
  readonly authBuckets: readonly NamedBucket[];
  readonly maxBodyBytes: number;
  readonly heartbeatMs: number;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly tracer: Tracer;
  /** What GET /health reports. Defaults to hosted and in-memory. */
  readonly health?: HealthInfo | undefined;
  /**
   * The desktop profile (ADR-046): loopback Host check, Tauri CORS, and bearer auth in place of cookies and tokens.
   * Undefined in hosted mode, where none of this applies.
   */
  readonly desktop?: DesktopGuards | undefined;
}

/**
 * Builds the HTTP app. Order matters: request context, body cap, CSRF origin check, then principal resolution, so the
 * cap protects the credential lookups. Signed-in routes are limited per principal and public routes per client address.
 * The long-lived stream is limited by its slot cap, not by buckets.
 */
export function createApp(deps: AppDeps): Hono<AppEnv> {
  const api = new Hono<AppEnv>();
  api.use("*", proxyTrustContext(deps.proxyTrust ?? NO_PROXY_TRUST));
  api.use("*", requestContext({ logger: deps.logger, tracer: deps.tracer }));
  // Audio routes and the material upload apply their own, larger caps inside the handler (see http/routes/speech.ts and
  // http/routes/materials.ts). Every other route keeps the text cap.
  const textBodyLimit = bodyLimit(deps.maxBodyBytes);
  const selfLimited = (method: string, path: string): boolean =>
    SPEECH_BODY_EXEMPT_PATHS.has(path) || (method === "POST" && path === MATERIAL_UPLOAD_PATH);
  const skipForAudio: MiddlewareHandler<AppEnv> = (c, next) =>
    selfLimited(c.req.method, c.req.path) ? next() : textBodyLimit(c, next);
  api.use("*", skipForAudio);
  // The desktop profile sends no cookies, so there is no ambient credential for CSRF to guard. Its bearer check answers
  // a request without the token with 401, where the origin check would answer 403.
  if (deps.desktop === undefined) api.use("*", csrfOriginGuard(deps.allowedOrigins));
  api.use("*", deps.desktop?.auth ?? principalMiddleware(deps.auth, deps.cookies));
  api.use("*", ownerScope());
  api.get(
    "/sessions/:sessionId/stream",
    sessionStreamHandler({
      streams: deps.streams,
      sessions: deps.services.sessions,
      slots: deps.slots,
      clock: deps.clock,
      heartbeatMs: deps.heartbeatMs,
    }),
  );
  mountRoutes(api, deps);

  const app = new Hono<AppEnv>();
  // Registered before the routes so they cover /health too. The desktop Host check comes first of all.
  if (deps.desktop !== undefined) {
    app.use("*", deps.desktop.host);
    app.use("*", deps.desktop.cors);
  }
  app.get("/health", healthHandler(deps.health ?? DEFAULT_HEALTH));
  app.route(API_BASE_PATH, api);
  registerErrorHandling(app, deps.logger);
  return app;
}

/** The route table: auth first, then the signed-in domain routes. Each route picks its limiter from its access rule. */
function mountRoutes(api: Hono<AppEnv>, deps: AppDeps): void {
  const userLimit = rateLimit({ store: deps.limiter, buckets: deps.buckets });
  const clientLimit = rateLimit({ store: deps.limiter, buckets: deps.authBuckets, key: clientKey });
  const authDeps = {
    auth: deps.auth,
    webOrigin: deps.webOrigin,
    clock: () => deps.clock.now(),
    cookies: deps.cookies,
  };
  // Desktop (ADR-046) has one local account: no sign-in, session or token routes. Its loopback caller gets no limiter,
  // since a per-principal budget would only throttle the learner's own app.
  const routes: readonly RouteEntry[] =
    deps.desktop === undefined
      ? [
          ...authRoutes(authDeps),
          ...authSessionRoutes({ auth: deps.auth }),
          ...buildRoutes(deps.services),
        ]
      : [meRoute(authDeps), ...buildRoutes(deps.services)];
  for (const route of routes) {
    const access = route.access ?? "principal";
    const limit =
      deps.desktop !== undefined ? unlimited : access === "public" ? clientLimit : userLimit;
    api.on(
      route.method.toUpperCase(),
      toHonoPath(route.path),
      accessGuard(access),
      limit,
      route.handle,
    );
  }
}

const unlimited: MiddlewareHandler<AppEnv> = (_c, next) => next();

/**
 * Applies the access rule before the limiter and any parsing, so an anonymous caller on a principal route gets 401 and
 * spends no bucket. It also covers hand-written route entries that do not go through `defineRoute`.
 */
function accessGuard(access: RouteAccess): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    enforceAccess(access, c);
    await next();
  };
}
