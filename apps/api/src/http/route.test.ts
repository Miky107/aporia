import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import type { AppEnv } from "./env.js";
import { defineRoute, toHonoPath, type RouteSpec } from "./route.js";
import { registerErrorHandling } from "./middleware/errors.js";

type AnySpec = RouteSpec<z.ZodType, z.ZodType, z.ZodType>;
type Handler = AnySpec["handler"];
type Responses = AnySpec["responses"];

function appWith(responses: Responses, body: z.ZodType | undefined, handler: Handler): Hono<AppEnv> {
  const base = { operationId: "t", method: "post" as const, path: "/t", responses, handler };
  const route = defineRoute(body === undefined ? base : { ...base, body });
  const app = new Hono<AppEnv>();
  app.on("POST", toHonoPath(route.path), route.handle);
  registerErrorHandling(app, silentLogger);
  return app;
}

describe("toHonoPath", () => {
  it("converts OpenAPI braces to Hono colons", () => {
    expect(toHonoPath("/threads/{threadId}/notebook")).toBe("/threads/:threadId/notebook");
  });
});

describe("defineRoute", () => {
  it("renders a declared success body as JSON", async () => {
    const app = appWith({ 200: z.object({ a: z.number() }) }, undefined, () => Promise.resolve({ status: 200, body: { a: 1 } }));
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ a: 1 });
  });

  it("answers an empty status without a body", async () => {
    const app = appWith({ 204: null }, undefined, () => Promise.resolve({ status: 204 }));
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
  });

  it("maps a response that breaks its schema to 500 without leaking issues", async () => {
    const app = appWith({ 200: z.object({ a: z.number() }) }, undefined, () =>
      Promise.resolve({ status: 200, body: { a: "not a number" } }),
    );
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("errors");
  });

  it("fails with 500 when the handler returns an undeclared status", async () => {
    const app = appWith({ 200: null }, undefined, () => Promise.resolve({ status: 201 }));
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(500);
  });

  it("rejects a malformed JSON body before the handler runs", async () => {
    let called = false;
    const app = appWith({ 202: null }, z.object({ x: z.number() }), () => {
      called = true;
      return Promise.resolve({ status: 202 });
    });
    const res = await app.request("/t", { method: "POST", body: "{", headers: { "content-type": "application/json" } });
    expect(res.status).toBe(400);
    expect(called).toBe(false);
  });

  it("treats an empty body as undefined", async () => {
    const app = appWith({ 202: null }, z.undefined(), () => Promise.resolve({ status: 202 }));
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(202);
  });
});
