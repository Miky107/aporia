import { serve } from "@hono/node-server";
import { createMetricsServer, type MetricsServer } from "./adapters/metrics/server.js";
import { createPrometheusMetrics } from "./adapters/metrics/prometheus.js";
import { createPinoLogger } from "./adapters/logging/pino-logger.js";
import { startOtel } from "./adapters/otel/sdk.js";
import { createOtelTracer, OTEL_INSTRUMENTATION_NAME } from "./adapters/otel/tracer.js";
import { noopTracer } from "./adapters/system/noop-tracer.js";
import { bootstrapOrphanSweep } from "./application/materials/orphan-sweep.js";
import {
  nextRetentionRunAt,
  scheduleRetentionPurge,
} from "./application/lifecycle/retention-purge.js";
import { openDatabase } from "./composition/database.js";
import { composeRoot, type Root } from "./composition/index.js";
import { loadConfig, type AppConfig } from "./config.js";
import { seedLocalUser } from "./infrastructure/db/local-user.js";
import type { Metrics } from "./ports/metrics.js";
import type { Logger } from "./ports/observability.js";

/** Queues the DB-only chains (retention purge, orphan sweep) when they are missing. PGlite is durable too. */
function scheduleDbJobs(config: AppConfig, root: Root, logger: Logger): void {
  // The purge chain re-queues itself each run. This queues tomorrow's run when the chain is missing (first boot, or a
  // lost job). With the chain intact, the same dedupe key is already queued and nothing is added.
  const durable =
    config.APORIA_PERSISTENCE === "pglite" ||
    (config.APORIA_PERSISTENCE === "db" && config.DATABASE_URL !== undefined);
  if (durable) {
    void scheduleRetentionPurge(root.jobs, nextRetentionRunAt(new Date())).then(
      undefined,
      (error: unknown) => {
        logger.error({ err: String(error) }, "retention.schedule_failed");
      },
    );
    // Same shape as the retention chain: the sweep re-queues itself, and this covers first boot or a lost job.
    void bootstrapOrphanSweep(root.orphanSweep).then(undefined, (error: unknown) => {
      logger.error({ err: String(error) }, "materials.orphan_sweep_schedule_failed");
    });
  }
}

/** The desktop sidecar has no scraper, and a fixed port would collide between apps; nothing listens there. */
const NO_METRICS_SERVER: MetricsServer = {
  start: () => Promise.resolve(0),
  close: () => Promise.resolve(),
};

/** Starts the metrics listener. A failed start logs and exits the process. */
function startMetrics(config: AppConfig, metrics: Metrics, logger: Logger): MetricsServer {
  if (config.runtime === "desktop") return NO_METRICS_SERVER;
  const metricsServer = createMetricsServer({
    metrics,
    host: config.METRICS_HOST,
    port: config.METRICS_PORT,
  });
  void metricsServer.start().then(
    (port) => {
      logger.info({ port, host: config.METRICS_HOST }, "metrics.listening");
    },
    (error: unknown) => {
      logger.error(
        { err: String(error), host: config.METRICS_HOST, port: config.METRICS_PORT },
        "metrics.start_failed",
      );
      process.exit(1);
    },
  );
  return metricsServer;
}

/** Logs the bound port and the runtime settings once the HTTP listener is up. */
function logListening(config: AppConfig, logger: Logger, port: number): void {
  logger.info(
    {
      port,
      runtime: config.runtime,
      profile: config.APORIA_PROFILE,
      persistence: config.APORIA_PERSISTENCE,
      guardrails: config.APORIA_GUARDRAILS_MODE,
    },
    "server.listening",
  );
}

async function main(): Promise<void> {
  const config = loadConfig(process.env);
  const logger = createPinoLogger(config.LOG_LEVEL);
  const tracer = config.OTEL_ENABLED ? createOtelTracer(OTEL_INSTRUMENTATION_NAME) : noopTracer;
  const metrics = createPrometheusMetrics();
  // PGlite opens and migrates before composition: its driver is async, and it must hold the data-dir lock first.
  const database = await openDatabase(config);
  if (database !== undefined && config.runtime === "desktop") {
    await seedLocalUser(database.driver.orm, new Date());
  }
  const root = composeRoot(config, process.env, {
    logger,
    tracer,
    metrics,
    database: database?.driver,
  });
  // Started after composeRoot: the tracer above is a global proxy, so spans reach the provider once it registers.
  const otel = startOtel(config, root.consents);
  root.worker.start();
  scheduleDbJobs(config, root, logger);

  const server = serve(
    {
      fetch: (request) => root.app.fetch(request),
      port: config.port,
      // Undefined binds every interface, as before the desktop profile existed.
      ...(config.listenHost === undefined ? {} : { hostname: config.listenHost }),
    },
    (info) => {
      logListening(config, logger, info.port);
    },
  );

  const metricsServer = startMetrics(config, metrics, logger);

  // Signal-only and idempotent: a second signal while draining is ignored. The root shuts down first so open SSE
  // streams end and server.close() can complete; the process exits once everything has drained.
  let draining = false;
  const shutdown = (signal: string): void => {
    if (draining) return;
    draining = true;
    logger.info({ signal }, "server.shutdown");
    const rootDone = root.shutdown();
    server.close(() => {
      void rootDone
        .finally(() => metricsServer.close())
        .finally(() => otel.shutdown())
        .finally(() => {
          // Last: the root has closed the driver, so the directory is free for the next process.
          database?.unlock();
          process.exit(0);
        });
    });
  };
  process.on("SIGINT", () => {
    shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    shutdown("SIGTERM");
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
