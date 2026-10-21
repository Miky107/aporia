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
import { composeRoot, type Root } from "./composition/index.js";
import { loadConfig, type AppConfig } from "./config.js";
import type { Metrics } from "./ports/metrics.js";
import type { Logger } from "./ports/observability.js";

/** Queues the DB-only chains (retention purge, orphan sweep) when they are missing. */
function scheduleDbJobs(config: AppConfig, root: Root, logger: Logger): void {
  // The purge chain re-queues itself each run. This queues tomorrow's run when the chain is missing (first boot, or a
  // lost job). With the chain intact, the same dedupe key is already queued and nothing is added.
  if (config.APORIA_PERSISTENCE === "db" && config.DATABASE_URL !== undefined) {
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

/** Starts the metrics listener. A failed start logs and exits the process. */
function startMetrics(config: AppConfig, metrics: Metrics, logger: Logger): MetricsServer {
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

function main(): void {
  const config = loadConfig(process.env);
  const logger = createPinoLogger(config.LOG_LEVEL);
  const tracer = config.OTEL_ENABLED ? createOtelTracer(OTEL_INSTRUMENTATION_NAME) : noopTracer;
  const metrics = createPrometheusMetrics();
  const root = composeRoot(config, process.env, { logger, tracer, metrics });
  // Started after composeRoot: the tracer above is a global proxy, so spans reach the provider once it registers.
  const otel = startOtel(config, root.consents);
  root.worker.start();
  scheduleDbJobs(config, root, logger);

  const server = serve(
    { fetch: (request) => root.app.fetch(request), port: config.PORT },
    (info) => {
      logger.info(
        {
          port: info.port,
          profile: config.APORIA_PROFILE,
          persistence: config.APORIA_PERSISTENCE,
          guardrails: config.APORIA_GUARDRAILS_MODE,
        },
        "server.listening",
      );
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

try {
  main();
} catch (error: unknown) {
  console.error(error);
  process.exit(1);
}
