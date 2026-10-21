import { afterEach, describe, expect, it } from "vitest";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { sendJson, type JsonCall, type JsonResult } from "../../test-support/http.js";

const TOKEN = "d".repeat(40);
const LOOPBACK_HOST = "127.0.0.1:8787";
const TAURI_ORIGIN = "tauri://localhost";

/**
 * The desktop profile on memory storage. The data dir named here is never opened: the persistence override replaces
 * the PGlite stores, so these tests cover the HTTP guards and not the database.
 */
const DESKTOP_ENV = {
  APORIA_DESKTOP: "true",
  APORIA_PERSISTENCE: "pglite",
  APORIA_DATA_DIR: "/nonexistent-aporia-data",
  APORIA_LOOPBACK_TOKEN: TOKEN,
};

let current: TestApp | undefined;

afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

function desktopApp(extraEnv: Record<string, string> = {}): TestApp {
  current = createTestApp({
    env: { ...DESKTOP_ENV, ...extraEnv },
    persistence: createMemoryPersistence({
      clock: systemClock,
      ids: uuidGenerator,
      logger: silentLogger,
    }),
  });
  return current;
}

function hostedApp(): TestApp {
  current = createTestApp();
  return current;
}

/** A request from the desktop webview or a local client: loopback Host, and the bearer token unless told otherwise. */
const local = (call: Omit<JsonCall, "headers">): JsonCall => ({
  token: TOKEN,
  ...call,
  headers: { host: LOOPBACK_HOST },
});

describe("desktop: Host validation", () => {
  it("answers /health without a bearer token, on a loopback Host", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, local({ method: "GET", path: "/health", anonymous: true }));
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, runtime: "desktop", persistence: "pglite" });
  });

  it.each(["localhost", "localhost:5173", "127.0.0.1", "127.0.0.1:45123"])(
    "accepts the loopback Host %s",
    async (host) => {
      const { app } = desktopApp();
      const result = await sendJson(app, {
        method: "GET",
        path: "/health",
        anonymous: true,
        headers: { host },
      });
      expect(result.status).toBe(200);
    },
  );

  it.each([
    "evil.example",
    "evil.example:8787",
    "127.0.0.1.evil.example",
    "localhost.evil.example",
    "[::1]:8787",
    "0.0.0.0:8787",
    "",
  ])("refuses the non-loopback Host %j, /health included", async (host) => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/health",
      anonymous: true,
      headers: { host },
    });
    expect(result.status).toBe(403);
    expect(result.body).toMatchObject({ status: 403, title: "Forbidden" });
  });

  it("refuses a rebound Host even with the right bearer token", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/v1/settings/providers",
      token: TOKEN,
      headers: { host: "attacker.example" },
    });
    expect(result.status).toBe(403);
  });
});

describe("desktop: bearer token", () => {
  it.each<[string, Partial<JsonCall>]>([
    ["no credential", { anonymous: true }],
    ["a wrong token", { token: "x".repeat(40) }],
    ["a token one character short", { token: TOKEN.slice(1) }],
    ["a token with a suffix", { token: `${TOKEN}x` }],
    [
      "a Basic credential",
      { anonymous: true, headers: { host: LOOPBACK_HOST, authorization: `Basic ${TOKEN}` } },
    ],
    [
      "only a session cookie",
      { anonymous: true, headers: { host: LOOPBACK_HOST, cookie: "aporia_session=anything" } },
    ],
  ])("answers 401 for %s", async (_label, extra) => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/v1/settings/providers",
      headers: { host: LOOPBACK_HOST },
      ...extra,
    });
    expect(result.status).toBe(401);
  });

  it("accepts the exact loopback token", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, local({ method: "GET", path: "/v1/settings/providers" }));
    expect(result.status).toBe(200);
  });

  it("does not let a request without a token reach a route that writes", async () => {
    const { app } = desktopApp();
    const result = await sendJson(
      app,
      local({
        method: "PUT",
        path: "/v1/settings/providers",
        body: { provider: "ollama-local" },
        anonymous: true,
      }),
    );
    expect(result.status).toBe(401);
  });
});

describe("desktop: no sign-in routes", () => {
  it.each([
    ["POST", "/v1/auth/signup"],
    ["POST", "/v1/auth/login"],
    ["POST", "/v1/auth/password/forgot"],
    ["GET", "/v1/auth/oauth/google/start"],
  ])("does not mount %s %s", async (method, path) => {
    const { app } = desktopApp();
    // A GET cannot carry a body, so only the POST routes get one.
    const body = method === "POST" ? {} : undefined;
    const result: JsonResult = await sendJson(
      app,
      local({ method, path, ...(body === undefined ? {} : { body }) }),
    );
    expect(result.status).toBe(404);
  });

  it("does not answer cookies: a session cookie is ignored and the bearer token is still required", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/v1/settings/providers",
      anonymous: true,
      headers: { host: LOOPBACK_HOST, cookie: "__Host-aporia_session=abc" },
    });
    expect(result.status).toBe(401);
    expect(result.headers.get("set-cookie")).toBeNull();
  });
});

describe("desktop: CORS", () => {
  it.each([TAURI_ORIGIN, "http://tauri.localhost"])(
    "allows the webview origin %s",
    async (origin) => {
      const { app } = desktopApp();
      const result = await sendJson(app, {
        method: "GET",
        path: "/health",
        anonymous: true,
        headers: { host: LOOPBACK_HOST, origin },
      });
      expect(result.headers.get("access-control-allow-origin")).toBe(origin);
      expect(result.headers.get("access-control-allow-credentials")).toBeNull();
    },
  );

  it("gives no allow-origin header to another origin", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/health",
      anonymous: true,
      headers: { host: LOOPBACK_HOST, origin: "https://evil.example" },
    });
    expect(result.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("admits the dev server origin of a debug build, and only that one", async () => {
    const { app } = desktopApp({ APORIA_DESKTOP_DEV_ORIGIN: "http://localhost:5173" });
    const ask = (origin: string): Promise<JsonResult> =>
      sendJson(app, {
        method: "GET",
        path: "/health",
        anonymous: true,
        headers: { host: LOOPBACK_HOST, origin },
      });
    expect((await ask("http://localhost:5173")).headers.get("access-control-allow-origin")).toBe(
      "http://localhost:5173",
    );
    expect(
      (await ask("http://localhost:5174")).headers.get("access-control-allow-origin"),
    ).toBeNull();
  });
});

describe("desktop: CORS — preflight", () => {
  it("answers the preflight for the webview with the bearer header and PUT", async () => {
    const { app } = desktopApp();
    const result = await sendJson(app, {
      method: "OPTIONS",
      path: "/v1/settings/providers",
      anonymous: true,
      headers: {
        host: LOOPBACK_HOST,
        origin: TAURI_ORIGIN,
        "access-control-request-method": "PUT",
        "access-control-request-headers": "authorization,content-type",
      },
    });
    expect(result.status).toBe(204);
    expect(result.headers.get("access-control-allow-origin")).toBe(TAURI_ORIGIN);
    expect(result.headers.get("access-control-allow-methods")).toContain("PUT");
    expect(result.headers.get("access-control-allow-headers")?.toLowerCase()).toContain(
      "authorization",
    );
  });
});

describe("hosted runtime is unchanged", () => {
  it("reports its profile on /health without any Host check", async () => {
    const { app } = hostedApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/health",
      anonymous: true,
      headers: { host: "api.aporia.example" },
    });
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, runtime: "hosted", persistence: "memory" });
  });

  it("still mounts sign-up", async () => {
    const { app } = hostedApp();
    const result = await sendJson(app, {
      method: "POST",
      path: "/v1/auth/signup",
      anonymous: true,
      headers: { host: "api.aporia.example" },
      body: {},
    });
    expect(result.status).not.toBe(404);
  });

  it("does not admit the Tauri webview origin", async () => {
    const { app } = hostedApp();
    const result = await sendJson(app, {
      method: "GET",
      path: "/health",
      anonymous: true,
      headers: { origin: TAURI_ORIGIN },
    });
    expect(result.headers.get("access-control-allow-origin")).not.toBe(TAURI_ORIGIN);
  });
});
