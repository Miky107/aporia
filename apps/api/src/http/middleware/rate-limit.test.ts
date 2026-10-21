import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createMemoryRateLimitStore } from "../../infrastructure/rate-limit/memory-store.js";
import type { AppEnv } from "../env.js";
import { registerErrorHandling } from "./errors.js";
import { buildUserBuckets, rateLimit } from "./rate-limit.js";

function buildApp(capacity: number, clock: { now: number }): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  registerErrorHandling(app, { debug() {}, info() {}, warn() {}, error() {} });
  app.use("*", async (c, next) => {
    const userId = c.req.header("x-user") ?? "u1";
    c.set("principal", {
      userId,
      tenantId: "t1",
      credential: "session",
      credentialId: `s-${userId}`,
      scopes: [],
    });
    await next();
  });
  app.use(
    "*",
    rateLimit({
      store: createMemoryRateLimitStore(),
      buckets: [{ name: "t", spec: { capacity, refillPerSecond: 0.1 } }],
      nowMs: () => clock.now,
    }),
  );
  app.get("/x", (c) => c.text("ok"));
  return app;
}

describe("rateLimit", () => {
  it("passes requests while tokens remain", async () => {
    const app = buildApp(2, { now: 0 });
    expect((await app.request("/x")).status).toBe(200);
    expect((await app.request("/x")).status).toBe(200);
  });

  it("answers 429 with Retry-After once exhausted", async () => {
    const app = buildApp(1, { now: 0 });
    await app.request("/x");
    const res = await app.request("/x");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("10");
    expect(res.headers.get("content-type")).toContain("application/problem+json");
    expect(((await res.json()) as { type: string }).type).toMatch(/\/rate-limited$/u);
  });

  it("isolates learners", async () => {
    const app = buildApp(1, { now: 0 });
    await app.request("/x", { headers: { "x-user": "a" } });
    expect((await app.request("/x", { headers: { "x-user": "a" } })).status).toBe(429);
    expect((await app.request("/x", { headers: { "x-user": "b" } })).status).toBe(200);
  });
});

describe("buildUserBuckets", () => {
  it("derives minute and hour buckets", () => {
    expect(buildUserBuckets({ perMinute: 60, perHour: 3600 })).toEqual([
      { name: "minute", spec: { capacity: 60, refillPerSecond: 1 } },
      { name: "hour", spec: { capacity: 3600, refillPerSecond: 1 } },
    ]);
  });
});
