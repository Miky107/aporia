import { afterEach, describe, expect, it } from "vitest";
import { createPrometheusMetrics } from "./prometheus.js";
import { createMetricsServer, type MetricsServer } from "./server.js";

const HOST = "127.0.0.1";
const running: MetricsServer[] = [];

afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => server.close()));
});

function serve(metrics = seededMetrics()): { server: MetricsServer; port: () => Promise<number> } {
  const server = createMetricsServer({ metrics, host: HOST, port: 0 });
  running.push(server);
  return { server, port: () => server.start() };
}

function seededMetrics() {
  const metrics = createPrometheusMetrics();
  metrics.counter("aporia_turns_total", "Turns.", ["outcome"]).inc({ outcome: "completed" });
  return metrics;
}

describe("createMetricsServer", () => {
  it("serves the exposition text on GET /metrics at the bound port", async () => {
    const { port } = serve();
    const bound = await port();
    expect(bound).toBeGreaterThan(0);
    const response = await fetch(`http://${HOST}:${String(bound)}/metrics`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^text\/plain; version=0\.0\.4/u);
    expect(await response.text()).toContain('aporia_turns_total{outcome="completed"} 1');
  });

  it("ignores the query string when matching the metrics path", async () => {
    const bound = await serve().port();
    const response = await fetch(`http://${HOST}:${String(bound)}/metrics?name[]=aporia`);
    expect(response.status).toBe(200);
  });

  it("answers 404 for any other path", async () => {
    const bound = await serve().port();
    const response = await fetch(`http://${HOST}:${String(bound)}/health`);
    expect(response.status).toBe(404);
  });

  it("answers 404 to a method other than GET", async () => {
    const bound = await serve().port();
    const response = await fetch(`http://${HOST}:${String(bound)}/metrics`, { method: "POST" });
    expect(response.status).toBe(404);
  });

  it("answers 500 when rendering the metrics fails", async () => {
    const metrics = {
      ...seededMetrics(),
      render: () => Promise.reject(new Error("registry broken")),
    };
    const bound = await serve(metrics).port();
    const response = await fetch(`http://${HOST}:${String(bound)}/metrics`);
    expect(response.status).toBe(500);
  });

  it("rejects when the address is already in use", async () => {
    const bound = await serve().port();
    const clash = createMetricsServer({ metrics: seededMetrics(), host: HOST, port: bound });
    running.push(clash);
    await expect(clash.start()).rejects.toThrow(/EADDRINUSE/u);
  });

  it("stops accepting connections after close", async () => {
    const { server, port } = serve();
    const bound = await port();
    await server.close();
    await expect(fetch(`http://${HOST}:${String(bound)}/metrics`)).rejects.toThrow();
  });

  it("resolves close at once when the server never started", async () => {
    const server = createMetricsServer({ metrics: seededMetrics(), host: HOST, port: 0 });
    await expect(server.close()).resolves.toBeUndefined();
  });
});
