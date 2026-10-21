import { GUARDRAILS, PROFILES, RUNTIME_POLICY } from "@aporia/core/generated";
import {
  timeoutScaleOf,
  type ModelCatalog,
  type ModelRuntime,
  type RuntimeTracer,
} from "@aporia/model-runtime";
import type { AgentGateway } from "@aporia/agent-gateway";
import type { DbDriver } from "@aporia/db";
import type { Hono } from "hono";
import { createApp } from "../app.js";
import { runtimeAppDeps } from "./desktop.js";
import { guardMetricsSink } from "../adapters/metrics/guard-sink.js";
import { createPrometheusMetrics } from "../adapters/metrics/prometheus.js";
import { declareAporiaMetrics } from "../adapters/metrics/registry.js";
import { createOtelRuntimeTracer } from "../adapters/otel/runtime-tracer.js";
import { OTEL_INSTRUMENTATION_NAME } from "../adapters/otel/tracer.js";
import { systemClock } from "../adapters/system/clock.js";
import { uuidGenerator } from "../adapters/system/ids.js";
import { noopTracer } from "../adapters/system/noop-tracer.js";
import { createNotebookExportSection } from "../application/notebook-export-section.js";
import { registerNotebookJobs } from "../application/notebook-jobs.js";
import { withSessionEventMetrics } from "../application/session-event-metrics.js";
import { createServices, type AppServices } from "../application/services.js";
import type { AppConfig, EnvSource } from "../config.js";
import { cookiePolicyFor } from "../http/cookies.js";
import { buildAuthBuckets, buildUserBuckets } from "../http/middleware/rate-limit.js";
import { createStreamSlots } from "../http/sse/stream-slots.js";
import type { AppEnv } from "../http/env.js";
import { resolveHost, type HostResolver } from "../infrastructure/net/host-resolver.js";
import { createProxyTrust } from "../infrastructure/net/proxy-trust.js";
import { keyedRateLimitStore } from "../infrastructure/rate-limit/keyed-store.js";
import { createSessionHub } from "../infrastructure/stream/session-hub.js";
import type { ConsentPolicy } from "../ports/consent.js";
import type { BlobStore } from "../ports/blob-store.js";
import type { EmailSender } from "../ports/email.js";
import { ERASURE_JOB_KIND } from "../ports/erasure-store.js";
import { EXPORT_JOB_KIND } from "../ports/export.js";
import type { AporiaMetrics, Metrics } from "../ports/metrics.js";
import type { Logger, Tracer } from "../ports/observability.js";
import type { JobQueue, JobWorker } from "../ports/jobs.js";
import type { MaterialsService } from "../ports/materials.js";
import type { NotebookModel } from "../ports/notebook-model.js";
import type { Persistence } from "../ports/persistence.js";
import type { Clock } from "../ports/runtime.js";
import type { SpeechPort } from "../ports/speech.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import type { AuthApi } from "../application/auth/auth-api.js";
import type { ChallengeDeps } from "../application/challenges/deps.js";
import type { ExportService } from "../application/export/export-service.js";
import { MATERIALS_INGEST_JOB } from "../application/materials/intake.js";
import {
  type OrphanSweepDeps,
  registerOrphanSweep,
} from "../application/materials/orphan-sweep.js";
import {
  createErasureService,
  type ErasureService,
} from "../application/erasure/erasure-service.js";
import { composeAuth } from "./auth.js";
import { composeAgents, withAgentModels, type AgentComposition } from "./agent-backend.js";
import { composeByok, type ByokComposition } from "./byok.js";
import { conceptEmbedderOf } from "./concept-embedder.js";
import { composeChallenges } from "./challenges.js";
import { registerCurriculumCompile } from "./curriculum.js";
import { composeMaterials, type MaterialsComposition } from "./materials.js";
import { composeExports, selectBlobStore } from "./exports.js";
import { composeFunnel } from "./funnel.js";
import { createGuardrailsKit, withGuardrails } from "./guarded-runtime.js";
import { composeJobs, type Jobs } from "./jobs.js";
import { buildCatalog, createRuntimeFromCatalog, type RuntimeOverrides } from "./model-runtime.js";
import { createStorage } from "./persistence.js";
import { buildSpeech, SPEECH_LIMITS } from "./speech.js";
import { closeAll } from "./shutdown.js";
import { registerRetention } from "./retention.js";
import { composeTutor, tenancyFor } from "./tutor.js";
import { createRuntimeNotebookModel } from "../infrastructure/model/runtime-notebook-model.js";
import { createUrlPolicy } from "./url-policy.js";

/** Replaceable parts. Production passes only `logger` and `tracer`; tests swap the runtime, storage or email sender. */
export interface RootOverrides {
  readonly logger: Logger;
  readonly tracer?: Tracer;
  readonly runtime?: ModelRuntime;
  readonly persistence?: Persistence;
  /** A driver opened before composition (PGlite, composition/database.ts). Required when persistence is pglite. */
  readonly database?: DbDriver | undefined;
  /** Replaces the export bundle store (tests). Default: memory with memory persistence, local disk otherwise. */
  readonly blobs?: BlobStore;
  readonly email?: EmailSender;
  /** Replaces the network for OAuth provider calls (the fake identity provider in tests). */
  readonly oauthFetch?: typeof fetch;
  readonly resolveHost?: HostResolver;
  readonly providers?: RuntimeOverrides["providers"];
  /** Coding-agent providers, set by composition on the desktop runtime. Callers leave it unset. */
  readonly agentProviders?: RuntimeOverrides["agentProviders"];
  /** Replaces the agent gateway (tests). Default: the real gateway, created only on the desktop runtime. */
  readonly agentGateway?: AgentGateway | undefined;
  readonly speech?: SpeechPort;
  readonly metrics?: Metrics;
}

export interface Root {
  readonly app: Hono<AppEnv>;
  /** Account, session and token service. Exposed for the dev-user tool and integration tests. */
  readonly auth: AuthApi;
  /** Background jobs. Not started here: `main` starts it once the process is ready, and tests drive it directly. */
  readonly worker: JobWorker;
  /** The job queue the routes read through. Exposed so integration tests can seed a job for an owner. */
  readonly jobs: JobQueue;
  /** Consent policy the trace exporter and the voice audio gate read. The consent routes write through the same policy. */
  readonly consents: ConsentPolicy;
  /** Export service (aporia-export/v1). Exposed so integration tests can run the bundle job directly. */
  readonly exports: ExportService;
  /** Erasure service (ADR-025). Exposed so integration tests can run the erase.scope handler directly. */
  readonly erasure: ErasureService;
  /** Materials service. Exposed so integration tests can read a material's status, for example to seed a ready one. */
  readonly materials: MaterialsService;
  /** Inputs of the daily materials orphan sweep. `main` queues its first run when durable; tests drive it directly. */
  readonly orphanSweep: OrphanSweepDeps;
  /** Stops the job worker, aborts running turns, then closes storage. Call after the HTTP server stopped accepting requests. */
  shutdown(): Promise<void>;
}

function buildRuntime(
  config: AppConfig,
  catalog: ModelCatalog,
  env: EnvSource,
  overrides: RootOverrides,
): ModelRuntime {
  if (overrides.runtime !== undefined) return overrides.runtime;
  // Model spans are recorded only when tracing is enabled; otherwise the runtime keeps its no-op default.
  const tracer: RuntimeTracer | undefined = config.OTEL_ENABLED
    ? createOtelRuntimeTracer(OTEL_INSTRUMENTATION_NAME)
    : undefined;
  return createRuntimeFromCatalog(catalog, env, {
    providers: overrides.providers,
    agentProviders: overrides.agentProviders,
    tracer,
  });
}

/** Counts every session event that reaches the log; the store's results and errors pass through unchanged. */
function withEventMetrics(persistence: Persistence, metrics: AporiaMetrics): Persistence {
  return { ...persistence, events: withSessionEventMetrics(persistence.events, metrics) };
}

/** The tenancy of the configured profile: its mode and privacy allowance, with the default session budget. */
function tenancyOf(config: AppConfig): ReturnType<typeof tenancyFor> {
  return tenancyFor(config.APORIA_PROFILE, PROFILES[config.APORIA_PROFILE].allowPrivacy);
}

type Storage = ReturnType<typeof createStorage>;

/** What the background and HTTP compositions read from the root. */
interface CoreParts {
  readonly config: AppConfig;
  readonly storage: Storage;
  readonly persistence: Persistence;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly overrides: RootOverrides;
  readonly runtime: ModelRuntime;
  /** One bundle and material store for export, erasure and materials: the erasure job deletes what the others wrote. */
  readonly blobs: BlobStore;
  readonly urls: UrlPolicy;
  readonly metrics: AporiaMetrics;
  readonly byok: ByokComposition;
  /** Coding agents of the desktop runtime; undefined on hosted. */
  readonly agents: AgentComposition | undefined;
}

interface Background {
  readonly queue: JobQueue;
  readonly worker: JobWorker;
  readonly exports: ExportService;
  readonly erasure: ErasureService;
  readonly notebookModel: NotebookModel;
  readonly challenges: ChallengeDeps;
  readonly materials: MaterialsService;
  readonly orphanSweep: OrphanSweepDeps;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The notebook model and its jobs (thread summary, review prompt, daily due check) on the shared worker. */
function registerNotebook(core: CoreParts, queue: JobQueue, worker: JobWorker): NotebookModel {
  const model = createRuntimeNotebookModel({
    runtime: core.runtime,
    tenancy: tenancyOf(core.config),
    ids: uuidGenerator,
  });
  registerNotebookJobs(worker, {
    store: core.persistence.notebook,
    events: core.persistence.learnerEvents,
    threads: core.persistence.threads,
    moments: core.persistence.moments,
    reviews: core.persistence.reviews,
    model,
    jobs: queue,
    clock: core.clock,
    logger: core.logger,
  });
  return model;
}

/** The services whose job handlers run on the shared worker, composed by `composeBackground`. */
interface BackgroundServices {
  readonly tenancy: ReturnType<typeof tenancyFor>;
  readonly materials: MaterialsComposition;
  readonly exports: ExportService;
  readonly erasure: ErasureService;
}

/** Registers the export, erasure, materials, curriculum, retention and orphan-sweep handlers on the shared worker. */
function registerBackgroundHandlers(
  core: CoreParts,
  jobs: Jobs,
  services: BackgroundServices,
): void {
  const { tenancy, materials, exports, erasure } = services;
  jobs.worker.register(EXPORT_JOB_KIND, exports.bundleHandler);
  jobs.worker.register(ERASURE_JOB_KIND, erasure.handler);
  jobs.worker.register(MATERIALS_INGEST_JOB, materials.ingestHandler);
  registerCurriculumCompile(jobs.worker, {
    persistence: core.persistence,
    materials: core.storage.materials,
    runtime: core.runtime,
    ids: uuidGenerator,
    tenancy,
  });
  registerRetention({
    store: core.storage.retention,
    exports: core.persistence.exports,
    blobs: core.blobs,
    jobs: jobs.queue,
    worker: jobs.worker,
    clock: core.clock,
    logger: core.logger,
  });
  registerOrphanSweep(jobs.worker, materials.orphanSweep);
}

/** The materials composition the export and erasure services build on. */
function backgroundMaterials(
  core: CoreParts,
  queue: JobQueue,
  tenancy: ReturnType<typeof tenancyFor>,
): MaterialsComposition {
  return composeMaterials({
    store: core.storage.materials,
    durable: core.storage.durable,
    blobs: core.blobs,
    jobs: queue,
    policy: core.urls,
    runtime: core.runtime,
    tenancy,
    metrics: core.metrics,
    clock: core.clock,
    ids: uuidGenerator,
    logger: core.logger,
    embedding: {
      baseUrl: core.config.APORIA_OPENAI_COMPATIBLE_BASE_URL,
      model: core.config.APORIA_EMBEDDING_MODEL,
      devFake: core.config.APORIA_DEV_FAKE_EMBEDDING && core.config.NODE_ENV !== "production",
    },
    vaultKeys: core.config,
    erasures: core.storage.erasures,
  });
}

/** Job queue and worker. The export, erasure, materials and curriculum jobs are registered on the same worker as the rest. */
function composeBackground(core: CoreParts): Background {
  const jobs = composeJobs({
    store: core.storage.jobs,
    clock: core.clock,
    ids: uuidGenerator,
    logger: core.logger,
  });
  const { blobs } = core;
  const tenancy = tenancyOf(core.config);
  // Composed before export and erasure, which take its section and its owner erasure.
  const materials = backgroundMaterials(core, jobs.queue, tenancy);
  const exports = composeExports(core.config, {
    persistence: core.persistence,
    accounts: core.storage.auth,
    jobs: jobs.queue,
    clock: core.clock,
    ids: uuidGenerator,
    logger: core.logger,
    blobs,
    extraSections: [
      materials.exportSection,
      materials.originalsExportSection,
      createNotebookExportSection({ exporter: core.persistence.notebookExporter }),
    ],
  });
  const erasure = createErasureService({
    store: core.storage.erasures,
    threads: core.persistence.threads,
    auth: core.storage.auth,
    jobs: jobs.queue,
    blobs,
    clock: core.clock,
    ids: uuidGenerator,
    logger: core.logger,
    graceMs: core.config.ERASURE_GRACE_DAYS * DAY_MS,
    eraseMaterials: materials.eraseOwner,
  });
  registerBackgroundHandlers(core, jobs, { tenancy, materials, exports, erasure });
  const notebookModel = registerNotebook(core, jobs.queue, jobs.worker);
  const { persistence, runtime, clock, logger } = core;
  const challenges = composeChallenges({
    persistence,
    runtime,
    tenancy,
    queue: jobs.queue,
    worker: jobs.worker,
    clock,
    logger,
  });
  return {
    queue: jobs.queue,
    worker: jobs.worker,
    exports,
    erasure,
    notebookModel,
    challenges,
    materials: materials.service,
    orphanSweep: materials.orphanSweep,
  };
}

type AppParts = Pick<
  Parameters<typeof createApp>[0],
  "services" | "streams" | "auth" | "limiter" | "clock" | "logger" | "tracer"
>;

/** The HTTP app: the composed parts plus the limits that come from configuration and guardrails. */
function buildApp(config: AppConfig, parts: AppParts): Hono<AppEnv> {
  return createApp({
    ...parts,
    ...runtimeAppDeps(config),
    slots: createStreamSlots(GUARDRAILS.rateLimit.streamsPerUser),
    webOrigin: config.webOrigin,
    cookies: cookiePolicyFor({
      development: config.NODE_ENV === "development",
      webOrigin: config.webOrigin,
    }),
    allowedOrigins: config.allowedOrigins,
    buckets: buildUserBuckets(GUARDRAILS.rateLimit.perUser),
    authBuckets: buildAuthBuckets(),
    proxyTrust: createProxyTrust(config.trustedProxies),
    maxBodyBytes: GUARDRAILS.input.maxBodyBytes,
    heartbeatMs: config.APORIA_STREAM_HEARTBEAT_MS,
  });
}

interface Core {
  readonly parts: CoreParts;
  readonly catalog: ModelCatalog;
  readonly auth: AuthApi;
}

/** Storage, auth, guardrails and the model runtime: everything the background and HTTP sides share. */
function composeCore(config: AppConfig, env: EnvSource, overrides: RootOverrides): Core {
  const { logger } = overrides;
  const metrics = declareAporiaMetrics(overrides.metrics ?? createPrometheusMetrics());
  const clock = systemClock;
  const storage = createStorage(
    config,
    { clock, ids: uuidGenerator, logger, database: overrides.database },
    overrides.persistence,
  );
  const persistence = withEventMetrics(storage.persistence, metrics);
  const auth = composeAuth(config, {
    store: storage.auth,
    clock,
    ids: uuidGenerator,
    email: overrides.email,
    fetch: overrides.oauthFetch,
  });
  const kit = createGuardrailsKit({
    mode: config.APORIA_GUARDRAILS_MODE,
    sink: guardMetricsSink(metrics),
  });
  const urls = createUrlPolicy(kit, overrides.resolveHost ?? resolveHost);
  const hosted = buildCatalog({
    profile: config.APORIA_PROFILE,
    openAiCompatibleBaseUrl: config.APORIA_OPENAI_COMPATIBLE_BASE_URL,
  });
  // The desktop runtime also drives the coding agents installed on this machine; hosted never spawns them.
  const agents =
    config.runtime === "desktop"
      ? composeAgents({ clock, gateway: overrides.agentGateway })
      : undefined;
  const catalog = agents === undefined ? hosted : withAgentModels(hosted);
  const byok = composeByok(config, { storage, urls, clock, logger, overrides });
  const inner = byok.wrap(
    buildRuntime(config, catalog, env, { ...overrides, agentProviders: agents?.providers }),
  );
  const runtime = config.APORIA_GUARDRAILS_MODE === "off" ? inner : withGuardrails(inner, kit);
  const blobs = overrides.blobs ?? selectBlobStore(config);
  const parts = {
    config,
    storage,
    persistence,
    clock,
    logger,
    overrides,
    runtime,
    blobs,
    urls,
    metrics,
    byok,
    agents,
  };
  return { parts, catalog, auth };
}

/** The tutor and the application services, decorated by the funnel that forwards events to the hub. */
function composeServices(
  core: Core,
  background: Background,
  hub: ReturnType<typeof createSessionHub>,
  tracer: Tracer,
): AppServices {
  const { config, persistence, runtime, metrics, clock, logger, overrides, byok } = core.parts;
  const funnel = composeFunnel({ forward: hub, metrics, clock, logger });
  const tutor = composeTutor({
    runtime,
    persistence,
    ids: uuidGenerator,
    profile: config.APORIA_PROFILE,
    allowPrivacy: PROFILES[config.APORIA_PROFILE].allowPrivacy,
    timeoutScale: timeoutScaleOf(core.catalog),
    turnMetrics: metrics,
    tracer,
  });
  return funnel.decorate(
    createServices({
      persistence,
      tutor,
      publisher: funnel.publisher,
      settings: byok.settings,
      speech: buildSpeech(config, overrides.speech),
      speechLimits: SPEECH_LIMITS,
      jobs: background.queue,
      exports: background.exports,
      erasure: background.erasure,
      notebookModel: background.notebookModel,
      challenges: background.challenges,
      materials: background.materials,
      conceptEmbedder: conceptEmbedderOf(config),
      agents: core.parts.agents?.directory,
      clock,
      logger,
      tracer,
    }),
  );
}

/** The one place that knows every concrete adapter. Everything else receives ports. */
export function composeRoot(config: AppConfig, env: EnvSource, overrides: RootOverrides): Root {
  const { logger, tracer = noopTracer } = overrides;
  const core = composeCore(config, env, overrides);
  const { persistence, storage, clock } = core.parts;
  const background = composeBackground(core.parts);
  const hub = createSessionHub({
    events: persistence.events,
    ringCapacity: RUNTIME_POLICY.streaming.sseHighWaterMark,
    pageSize: RUNTIME_POLICY.streaming.replayPageSize,
  });
  const services = composeServices(core, background, hub, tracer);
  const app = buildApp(config, {
    services,
    streams: hub,
    auth: core.auth,
    limiter: keyedRateLimitStore(storage.rateLimit, config.rateLimitKeySecret),
    clock,
    logger,
    tracer,
  });
  return {
    app,
    auth: core.auth,
    worker: background.worker,
    jobs: background.queue,
    consents: persistence.consents,
    exports: background.exports,
    erasure: background.erasure,
    materials: background.materials,
    orphanSweep: background.orphanSweep,
    shutdown: closeAll(services, persistence, background.worker, core.parts.agents),
  };
}
