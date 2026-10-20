import { GUARDRAILS, PROFILES, RUNTIME_POLICY } from "@aporia/core/generated";
import { timeoutScaleOf, type ModelCatalog, type ModelRuntime } from "@aporia/model-runtime";
import type { Hono } from "hono";
import { createApp } from "../app.js";
import { systemClock } from "../adapters/system/clock.js";
import { uuidGenerator } from "../adapters/system/ids.js";
import { noopTracer } from "../adapters/system/noop-tracer.js";
import { createServices } from "../application/services.js";
import type { AppConfig, EnvSource } from "../config.js";
import { buildUserBuckets } from "../http/middleware/rate-limit.js";
import { createStreamSlots } from "../http/sse/stream-slots.js";
import type { AppEnv } from "../http/env.js";
import { createTokenVerifier } from "../infrastructure/auth/token-verifier.js";
import { createMemoryCredentialVault } from "../infrastructure/memory/credential-vault.js";
import { resolveHost, type HostResolver } from "../infrastructure/net/host-resolver.js";
import { createMemoryRateLimitStore } from "../infrastructure/rate-limit/memory-store.js";
import { createSessionHub } from "../infrastructure/stream/session-hub.js";
import type { TokenVerifier } from "../ports/auth.js";
import type { Logger, Tracer } from "../ports/observability.js";
import type { Persistence } from "../ports/persistence.js";
import { createGuardrailsKit, withGuardrails } from "./guarded-runtime.js";
import { buildCatalog, createRuntimeFromCatalog, type RuntimeOverrides } from "./model-runtime.js";
import { createPersistence } from "./persistence.js";
import { composeTutor } from "./tutor.js";
import { createUrlPolicy } from "./url-policy.js";

/** Replaceable parts. Production passes only `logger` and `tracer`; tests swap the runtime, storage or verifier. */
export interface RootOverrides {
  readonly logger: Logger;
  readonly tracer?: Tracer;
  readonly runtime?: ModelRuntime;
  readonly persistence?: Persistence;
  readonly verifier?: TokenVerifier;
  readonly resolveHost?: HostResolver;
  readonly providers?: RuntimeOverrides["providers"];
}

export interface Root {
  readonly app: Hono<AppEnv>;
  /** Aborts running turns, then closes storage. Call after the HTTP server stopped accepting requests. */
  shutdown(): Promise<void>;
}

function buildVerifier(config: AppConfig): TokenVerifier {
  return createTokenVerifier({
    audience: config.APORIA_JWT_AUDIENCE,
    issuer: config.APORIA_JWT_ISSUER,
    tenantClaim: config.APORIA_JWT_TENANT_CLAIM,
    ...(config.APORIA_JWKS_URL === undefined ? {} : { jwksUrl: config.APORIA_JWKS_URL }),
    ...(config.jwtSecret === undefined ? {} : { secret: config.jwtSecret }),
  });
}

function buildRuntime(catalog: ModelCatalog, env: EnvSource, overrides: RootOverrides): ModelRuntime {
  if (overrides.runtime !== undefined) return overrides.runtime;
  return createRuntimeFromCatalog(catalog, env, { providers: overrides.providers });
}

/** The one place that knows every concrete adapter. Everything else receives ports. */
export function composeRoot(config: AppConfig, env: EnvSource, overrides: RootOverrides): Root {
  const { logger } = overrides;
  const tracer = overrides.tracer ?? noopTracer;
  const clock = systemClock;
  const persistence = overrides.persistence ?? createPersistence(config, { clock, ids: uuidGenerator, logger });
  const kit = createGuardrailsKit({ mode: config.APORIA_GUARDRAILS_MODE });
  const catalog = buildCatalog({ profile: config.APORIA_PROFILE, openAiCompatibleBaseUrl: config.APORIA_OPENAI_COMPATIBLE_BASE_URL });
  const inner = buildRuntime(catalog, env, overrides);
  const runtime = config.APORIA_GUARDRAILS_MODE === "off" ? inner : withGuardrails(inner, kit);
  const hub = createSessionHub({
    events: persistence.events,
    ringCapacity: RUNTIME_POLICY.streaming.sseHighWaterMark,
    pageSize: RUNTIME_POLICY.streaming.replayPageSize,
  });
  const tutor = composeTutor({
    runtime,
    persistence,
    ids: uuidGenerator,
    profile: config.APORIA_PROFILE,
    allowPrivacy: PROFILES[config.APORIA_PROFILE].allowPrivacy,
    timeoutScale: timeoutScaleOf(catalog),
  });
  const services = createServices({
    persistence,
    tutor,
    publisher: hub,
    vault: createMemoryCredentialVault(),
    urls: createUrlPolicy(kit, overrides.resolveHost ?? resolveHost),
    clock,
    logger,
    tracer,
  });
  const app = createApp({
    services,
    streams: hub,
    slots: createStreamSlots(GUARDRAILS.rateLimit.streamsPerUser),
    verifier: overrides.verifier ?? buildVerifier(config),
    limiter: createMemoryRateLimitStore(),
    buckets: buildUserBuckets(GUARDRAILS.rateLimit.perUser),
    maxBodyBytes: GUARDRAILS.input.maxBodyBytes,
    heartbeatMs: config.APORIA_STREAM_HEARTBEAT_MS,
    clock,
    logger,
    tracer,
  });
  return {
    app,
    shutdown: async () => {
      await services.runner.shutdown();
      await persistence.close();
    },
  };
}
