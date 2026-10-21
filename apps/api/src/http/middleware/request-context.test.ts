import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { OWNER_ATTRIBUTE } from "../../adapters/otel/consent-gated-exporter.js";
import type { Principal } from "../../ports/auth.js";
import type { Logger, SpanAttributes, SpanHandle, Tracer } from "../../ports/observability.js";
import type { AppEnv } from "../env.js";
import { principalMiddleware } from "./auth.js";
import { requestContext } from "./request-context.js";

const SESSION_ID = "5f0c2a7e-1b7d-4c1e-9a55-2d9f8e7b6a10";
const PRINCIPAL: Principal = {
  userId: "user-1",
  tenantId: "tenant-1",
  credential: "personal-token",
  credentialId: "tok-1",
  scopes: ["read"],
};

/** Captures the attributes of the request span, including those set after the handler ran. */
function capturingTracer(): { tracer: Tracer; attributes: Record<string, string | number> } {
  const attributes: Record<string, string | number> = {};
  const handle: SpanHandle = {
    setAttribute: (key, value) => {
      attributes[key] = value;
    },
  };
  const tracer: Tracer = {
    withSpan: (_name, initial: SpanAttributes, work) => {
      Object.assign(attributes, initial);
      return work(handle);
    },
    withSpanSync: (_name, _initial, work) => work(handle),
  };
  return { tracer, attributes };
}

function silentLogger(): Logger {
  const noop = () => undefined;
  return { debug: noop, info: noop, warn: noop, error: noop };
}

describe("requestContext", () => {
  it("sets an x-request-id header on every response", async () => {
    const { tracer } = capturingTracer();
    const api = new Hono<AppEnv>();
    api.use("*", requestContext({ logger: silentLogger(), tracer }));
    api.get("/threads", (c) => c.json({ ok: true }));
    const app = new Hono<AppEnv>();
    app.route("/v1", api);

    const res = await app.request("/v1/threads");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });

  it("records the route template and a hashed request id, never the raw path", async () => {
    const { tracer, attributes } = capturingTracer();
    const api = new Hono<AppEnv>();
    api.use("*", requestContext({ logger: silentLogger(), tracer }));
    api.post("/sessions/:sessionId/turns", (c) => c.json({ ok: true }));
    const app = new Hono<AppEnv>();
    app.route("/v1", api);

    const res = await app.request(`/v1/sessions/${SESSION_ID}/turns`, { method: "POST" });
    expect(res.status).toBe(200);
    expect(attributes["http.route"]).toBe("/v1/sessions/:sessionId/turns");
    expect(attributes["http.status_code"]).toBe(200);
    expect(attributes["http.method"]).toBe("POST");
    expect(String(attributes["aporia.request_hash"])).toMatch(/^[0-9a-f]{16}$/u);
    expect(JSON.stringify(attributes)).not.toContain(SESSION_ID);
    expect(attributes).not.toHaveProperty("http.target");
  });

  it("names unmatched requests as unmatched", async () => {
    const { tracer, attributes } = capturingTracer();
    const api = new Hono<AppEnv>();
    api.use("*", requestContext({ logger: silentLogger(), tracer }));
    const app = new Hono<AppEnv>();
    app.route("/v1", api);

    const res = await app.request(`/v1/sessions/${SESSION_ID}/nowhere`);
    expect(res.status).toBe(404);
    expect(attributes["http.route"]).toBe("unmatched");
  });
});

describe("requestContext owner attribute", () => {
  it("records the owner on the request span only when a principal authenticated the request", async () => {
    const authenticated = capturingTracer();
    const api = new Hono<AppEnv>();
    api.use("*", requestContext({ logger: silentLogger(), tracer: authenticated.tracer }));
    api.use("*", principalMiddleware({ resolvePrincipal: () => Promise.resolve(PRINCIPAL) }));
    api.get("/threads", (c) => c.json({ ok: true }));
    const app = new Hono<AppEnv>();
    app.route("/v1", api);

    const res = await app.request("/v1/threads", { headers: { authorization: "Bearer apt_abc" } });
    expect(res.status).toBe(200);
    expect(authenticated.attributes[OWNER_ATTRIBUTE]).toBe(PRINCIPAL.userId);

    const anonymous = capturingTracer();
    const anonymousApi = new Hono<AppEnv>();
    anonymousApi.use("*", requestContext({ logger: silentLogger(), tracer: anonymous.tracer }));
    anonymousApi.use(
      "*",
      principalMiddleware({ resolvePrincipal: () => Promise.resolve(PRINCIPAL) }),
    );
    anonymousApi.get("/threads", (c) => c.json({ ok: true }));
    const anonymousApp = new Hono<AppEnv>();
    anonymousApp.route("/v1", anonymousApi);

    await anonymousApp.request("/v1/threads");
    expect(anonymous.attributes).not.toHaveProperty(OWNER_ATTRIBUTE);
  });
});

describe("requestContext query string", () => {
  it("never records the query string, so an export download token stays out of logs and spans", async () => {
    const token = "t".repeat(43);
    const logged: unknown[] = [];
    const logger: Logger = {
      ...silentLogger(),
      info: (...args: unknown[]) => {
        logged.push(args);
      },
    };
    const { tracer, attributes } = capturingTracer();
    const api = new Hono<AppEnv>();
    api.use("*", requestContext({ logger, tracer }));
    api.get("/me/exports/:exportId/download", (c) => c.json({ ok: true }));
    const app = new Hono<AppEnv>();
    app.route("/v1", api);

    const res = await app.request(`/v1/me/exports/exp-1/download?token=${token}`);
    expect(res.status).toBe(200);
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged)).toContain("/v1/me/exports/exp-1/download");
    expect(JSON.stringify(logged)).not.toContain(token);
    expect(JSON.stringify(attributes)).not.toContain(token);
  });
});
