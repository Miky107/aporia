import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Metrics } from "../../ports/metrics.js";

export interface MetricsServerOptions {
  readonly metrics: Metrics;
  readonly host: string;
  /** 0 asks the OS for a free port; `start` resolves with the port actually bound. */
  readonly port: number;
}

export interface MetricsServer {
  /** Binds the listener and resolves with the bound port. Rejects when the address is unavailable. */
  start(): Promise<number>;
  /** Stops listening and drops open connections. Resolves at once when the server never started. */
  close(): Promise<void>;
}

const METRICS_PATH = "/metrics";

/** Serves `GET /metrics` in the text exposition format. Everything else answers 404. */
export function createMetricsServer(options: MetricsServerOptions): MetricsServer {
  const { metrics, host, port } = options;
  const server = createServer((request, response) => {
    void answer(metrics, request, response);
  });
  return {
    start: () => listen(server, host, port),
    close: () => stop(server),
  };
}

function listen(
  server: ReturnType<typeof createServer>,
  host: string,
  port: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const onError = (error: Error): void => {
      reject(error);
    };
    server.once("error", onError);
    server.listen(port, host, () => {
      server.off("error", onError);
      resolve(boundPort(server, port));
    });
  });
}

function boundPort(server: ReturnType<typeof createServer>, fallback: number): number {
  const address = server.address();
  return typeof address === "object" && address !== null ? address.port : fallback;
}

function stop(server: ReturnType<typeof createServer>): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!server.listening) {
      resolve();
      return;
    }
    server.closeAllConnections();
    server.close((error) => {
      if (error === undefined) resolve();
      else reject(error);
    });
  });
}

async function answer(
  metrics: Metrics,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== "GET" || pathOf(request) !== METRICS_PATH) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await metrics.render();
    response.writeHead(200, { "content-type": metrics.contentType }).end(body);
  } catch {
    response.writeHead(500).end();
  }
}

function pathOf(request: IncomingMessage): string {
  return new URL(request.url ?? "/", "http://localhost").pathname;
}
