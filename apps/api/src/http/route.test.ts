import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { silentLogger } from "../adapters/logging/silent-logger.js";
import type { Principal } from "../ports/auth.js";
import type { RouteAccess } from "./access.js";
import type { AppEnv } from "./env.js";
import { defineRoute, toHonoPath, type RouteResult, type RouteSpec } from "./route.js";
import { registerErrorHandling } from "./middleware/errors.js";

type Responses = RouteSpec<z.ZodType, z.ZodType, z.ZodType, RouteAccess>["responses"];
type Handler = (input: { readonly principal: Principal | undefined }) => Promise<RouteResult>;

interface AppOptions {
  /** Public by default so the shape tests stay focused on rendering; access tests pass `principal` routes explicitly. */
  readonly access?: RouteAccess;
  /** A principal the app presents to the route, as the principal middleware would. */
  readonly presented?: Principal;
}

const SESSION_PRINCIPAL: Principal = {
  userId: "user-1",
  tenantId: "tenant-1",
  credential: "session",
  credentialId: "s-1",
  scopes: [],
};

function appWith(
  responses: Responses,
  body: z.ZodType | undefined,
  handler: Handler,
  options: AppOptions = {},
): Hono<AppEnv> {
  const access = options.access ?? "public";
  const presented = options.presented;
  const base = {
    operationId: "t",
    method: "post" as const,
    path: "/t",
    responses,
    access,
    handler,
  };
  const route = defineRoute(body === undefined ? base : { ...base, body });
  const app = new Hono<AppEnv>();
  if (presented !== undefined)
    app.use("*", async (c, next) => {
      c.set("principal", presented);
      await next();
    });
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
    const app = appWith({ 200: z.object({ a: z.number() }) }, undefined, () =>
      Promise.resolve({ status: 200, body: { a: 1 } }),
    );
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
    const res = await app.request("/t", {
      method: "POST",
      body: "{",
      headers: { "content-type": "application/json" },
    });
    expect(res.status).toBe(400);
    expect(called).toBe(false);
  });

  it("treats an empty body as undefined", async () => {
    const app = appWith({ 202: null }, z.undefined(), () => Promise.resolve({ status: 202 }));
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(202);
  });
});

describe("defineRoute access", () => {
  it("answers 401 to an anonymous caller on a principal route before parsing the body", async () => {
    let called = false;
    const app = appWith(
      { 202: null },
      z.object({ x: z.number() }),
      () => {
        called = true;
        return Promise.resolve({ status: 202 });
      },
      { access: "principal" },
    );
    const res = await app.request("/t", {
      method: "POST",
      body: "{",
      headers: { "content-type": "application/json" },
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain("Bearer");
    expect(called).toBe(false);
  });

  it("passes the principal and its user id to a principal route", async () => {
    let seen: string | undefined;
    const app = appWith(
      { 200: z.object({ userId: z.string() }) },
      undefined,
      (input) => {
        seen = input.principal?.userId;
        return Promise.resolve({ status: 200, body: { userId: input.principal?.userId ?? "" } });
      },
      { access: "principal", presented: SESSION_PRINCIPAL },
    );
    const res = await app.request("/t", { method: "POST" });
    expect(res.status).toBe(200);
    expect(seen).toBe("user-1");
  });

  it("lets a public route run without a principal and hands it over when one is presented", async () => {
    const seen: (string | undefined)[] = [];
    const handler: Handler = (input) => {
      seen.push(input.principal?.userId);
      return Promise.resolve({ status: 202 });
    };
    expect(
      (
        await appWith({ 202: null }, undefined, handler, { access: "public" }).request("/t", {
          method: "POST",
        })
      ).status,
    ).toBe(202);
    expect(
      (
        await appWith({ 202: null }, undefined, handler, {
          access: "public",
          presented: SESSION_PRINCIPAL,
        }).request("/t", { method: "POST" })
      ).status,
    ).toBe(202);
    expect(seen).toEqual([undefined, "user-1"]);
  });
});
