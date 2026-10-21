import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { currentOwner } from "../../application/byok/owner-scope.js";
import { ownerScoped } from "../../composition/jobs.js";
import type { Principal } from "../../ports/auth.js";
import type { Job, JobContext, JobHandler, JobWorker } from "../../ports/jobs.js";
import type { AppEnv } from "../env.js";
import { ownerScope } from "./owner-scope.js";

const PRINCIPAL: Principal = {
  userId: "learner-1",
  tenantId: "tenant-1",
  credential: "session",
  credentialId: "session-1",
  scopes: ["read"],
};

function appAs(principal: Principal | undefined): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    if (principal !== undefined) c.set("principal", principal);
    await next();
  });
  app.use("*", ownerScope());
  app.get("/owner", async (c) => {
    await Promise.resolve();
    return c.json({ owner: currentOwner() ?? null });
  });
  return app;
}

describe("ownerScope middleware", () => {
  it("runs a signed-in request in its principal's scope and an anonymous one unscoped", async () => {
    expect(await (await appAs(PRINCIPAL).request("/owner")).json()).toEqual({ owner: "learner-1" });
    expect(await (await appAs(undefined).request("/owner")).json()).toEqual({ owner: null });
    expect(currentOwner()).toBeUndefined();
  });
});

describe("ownerScoped job worker", () => {
  it("runs every handler in its job owner's scope", async () => {
    const handlers = new Map<string, JobHandler>();
    const inner: JobWorker = {
      register: (kind, handler) => handlers.set(kind, handler as JobHandler),
      start: () => undefined,
      stop: () => Promise.resolve(),
    };
    ownerScoped(inner).register("probe", async () => {
      await Promise.resolve();
      return currentOwner() ?? null;
    });
    const job = { id: "job-1", kind: "probe", ownerId: "learner-2", payload: {} } as Job;
    const ctx: JobContext = {
      signal: new AbortController().signal,
      progress: () => Promise.resolve(),
    };
    expect(await handlers.get("probe")?.(job, ctx)).toBe("learner-2");
  });
});
