import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import type { AppEnv } from "../env.js";
import { csrfOriginGuard, requestOrigin } from "./csrf.js";
import { registerErrorHandling } from "./errors.js";

const ALLOWED = "http://localhost:5173";

function appFor(): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", csrfOriginGuard([ALLOWED]));
  app.get("/r", (c) => c.text("read"));
  app.post("/r", (c) => c.text("wrote"));
  registerErrorHandling(app, silentLogger);
  return app;
}

function post(app: Hono<AppEnv>, headers: Record<string, string>): Promise<Response> {
  return Promise.resolve(app.request("/r", { method: "POST", headers }));
}

describe("requestOrigin", () => {
  it("prefers the Origin header over the Referer", () => {
    expect(requestOrigin("http://a.test", "http://b.test/page")).toBe("http://a.test");
  });

  it("falls back to the Referer's origin when there is no Origin", () => {
    expect(requestOrigin(undefined, `${ALLOWED}/scenes?thread=1`)).toBe(ALLOWED);
  });

  it("is undefined when neither header is present or the Referer is not a URL", () => {
    expect(requestOrigin(undefined, undefined)).toBeUndefined();
    expect(requestOrigin(undefined, "not a url")).toBeUndefined();
  });
});

describe("csrfOriginGuard", () => {
  it("lets safe methods through without an origin", async () => {
    expect((await appFor().request("/r")).status).toBe(200);
  });

  it("refuses an unsafe request with no origin", async () => {
    const res = await post(appFor(), {});
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("csrf-origin-rejected");
  });

  it("refuses a foreign origin and the opaque null origin", async () => {
    expect((await post(appFor(), { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(appFor(), { origin: "null" })).status).toBe(403);
  });

  it("accepts an allowed origin", async () => {
    expect((await post(appFor(), { origin: ALLOWED })).status).toBe(200);
  });

  it("falls back to the Referer when the Origin header is absent", async () => {
    expect((await post(appFor(), { referer: `${ALLOWED}/scenes` })).status).toBe(200);
    expect((await post(appFor(), { referer: "https://evil.example/page" })).status).toBe(403);
  });

  it("skips the check for a bearer request, which is not an ambient credential", async () => {
    const res = await post(appFor(), {
      authorization: "Bearer apt_example",
      origin: "https://evil.example",
    });
    expect(res.status).toBe(200);
  });
});
