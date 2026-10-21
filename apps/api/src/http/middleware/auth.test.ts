import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import type { Principal } from "../../ports/auth.js";
import type { AppEnv } from "../env.js";
import { principalMiddleware } from "./auth.js";

const SESSION_COOKIE = "__Host-aporia_session";
const PRINCIPAL: Principal = {
  userId: "user-1",
  tenantId: "tenant-1",
  credential: "personal-token",
  credentialId: "tok-1",
  scopes: ["read"],
};

function buildApp(resolve: (raw: string) => Promise<Principal | undefined>): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", principalMiddleware({ resolvePrincipal: resolve }));
  app.get("/who", (c) => c.json({ userId: c.get("principal")?.userId ?? null }));
  return app;
}

describe("principalMiddleware", () => {
  it("resolves a personal access token from the bearer header", async () => {
    const resolve = vi.fn(() => Promise.resolve(PRINCIPAL));
    const res = await buildApp(resolve).request("/who", {
      headers: { authorization: "Bearer apt_abc" },
    });
    expect(await res.json()).toEqual({ userId: "user-1" });
    expect(resolve).toHaveBeenCalledWith("apt_abc");
  });

  it("resolves a session token from the cookie when no header is sent", async () => {
    const resolve = vi.fn(() => Promise.resolve({ ...PRINCIPAL, credential: "session" as const }));
    const res = await buildApp(resolve).request("/who", {
      headers: { cookie: `${SESSION_COOKIE}=aps_xyz` },
    });
    expect(await res.json()).toEqual({ userId: "user-1" });
    expect(resolve).toHaveBeenCalledWith("aps_xyz");
  });

  it("lets a bearer header decide alone, so the cookie is never consulted", async () => {
    const resolve = vi.fn(() => Promise.resolve(undefined));
    const res = await buildApp(resolve).request("/who", {
      headers: { authorization: "Bearer aps_session", cookie: `${SESSION_COOKIE}=aps_session` },
    });
    expect(await res.json()).toEqual({ userId: null });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("treats a malformed bearer header as anonymous even when a valid cookie is present", async () => {
    const resolve = vi.fn(() => Promise.resolve(PRINCIPAL));
    const res = await buildApp(resolve).request("/who", {
      headers: { authorization: "Basic dXNlcjpwYXNz", cookie: `${SESSION_COOKIE}=aps_xyz` },
    });
    expect(await res.json()).toEqual({ userId: null });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("never accepts a personal access token from the cookie", async () => {
    const resolve = vi.fn(() => Promise.resolve(PRINCIPAL));
    const res = await buildApp(resolve).request("/who", {
      headers: { cookie: `${SESSION_COOKIE}=apt_abc` },
    });
    expect(await res.json()).toEqual({ userId: null });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("is anonymous when no credential is presented, and never rejects by itself", async () => {
    const resolve = vi.fn(() => Promise.resolve(PRINCIPAL));
    const res = await buildApp(resolve).request("/who");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ userId: null });
    expect(resolve).not.toHaveBeenCalled();
  });

  it("is anonymous when the resolver rejects the token", async () => {
    const res = await buildApp(() => Promise.resolve(undefined)).request("/who", {
      headers: { authorization: "Bearer apt_revoked" },
    });
    expect(await res.json()).toEqual({ userId: null });
  });
});
