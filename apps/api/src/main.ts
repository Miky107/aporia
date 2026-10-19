import { serve } from "@hono/node-server";
import { loadConfig } from "./config.js";
import { createApp } from "./app.js";
import { createMemoryPorts } from "./adapters/memory/index.js";
import { createPinoLogger } from "./adapters/logging/pino-logger.js";
import { createOtelTracer } from "./adapters/otel/tracer.js";
import { startOtel } from "./adapters/otel/sdk.js";
import { noopTracer } from "./adapters/system/noop-tracer.js";
import { systemClock } from "./adapters/system/clock.js";
import { uuidGenerator } from "./adapters/system/ids.js";

const SERVICE_NAME = "aporia-api";

function main(): void {
  const config = loadConfig(process.env);
  const logger = createPinoLogger(config.LOG_LEVEL);
  const otel = startOtel(config.OTEL_ENABLED);
  const tracer = config.OTEL_ENABLED ? createOtelTracer(SERVICE_NAME) : noopTracer;
  const ports = { ...createMemoryPorts(), clock: systemClock, ids: uuidGenerator };
  const app = createApp({ ports, logger, tracer });

  const server = serve({ fetch: (request) => app.fetch(request), port: config.PORT }, (info) => {
    logger.info({ port: info.port }, "server.listening");
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "server.shutdown");
    server.close(() => {
      void otel.shutdown().finally(() => { process.exit(0); });
    });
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
