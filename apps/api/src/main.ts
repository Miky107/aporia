import { serve } from "@hono/node-server";
import { createPinoLogger } from "./adapters/logging/pino-logger.js";
import { startOtel } from "./adapters/otel/sdk.js";
import { createOtelTracer } from "./adapters/otel/tracer.js";
import { noopTracer } from "./adapters/system/noop-tracer.js";
import { composeRoot } from "./composition/index.js";
import { loadConfig } from "./config.js";

const SERVICE_NAME = "aporia-api";

function main(): void {
  const config = loadConfig(process.env);
  const logger = createPinoLogger(config.LOG_LEVEL);
  const otel = startOtel(config.OTEL_ENABLED);
  const tracer = config.OTEL_ENABLED ? createOtelTracer(SERVICE_NAME) : noopTracer;
  const root = composeRoot(config, process.env, { logger, tracer });

  const server = serve({ fetch: (request) => root.app.fetch(request), port: config.PORT }, (info) => {
    logger.info({ port: info.port, profile: config.APORIA_PROFILE, persistence: config.APORIA_PERSISTENCE, guardrails: config.APORIA_GUARDRAILS_MODE }, "server.listening");
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "server.shutdown");
    server.close(() => {
      void root.shutdown().finally(() => otel.shutdown()).finally(() => { process.exit(0); });
    });
    void root.shutdown();
  };
  process.once("SIGINT", () => { shutdown("SIGINT"); });
  process.once("SIGTERM", () => { shutdown("SIGTERM"); });
}

try {
  main();
} catch (error: unknown) {
  console.error(error);
  process.exit(1);
}
