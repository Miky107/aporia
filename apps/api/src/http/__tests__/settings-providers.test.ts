import { systemClock } from "@aporia/model-runtime";
import { createScriptedProvider, errorOf, failAttempt } from "@aporia/model-runtime/testing";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock as appClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { Logger } from "../../ports/observability.js";
import { createTestApp, type TestApp, type TestAppOptions } from "../../test-support/app.js";
import { bodyOf, sendJson, type JsonResult } from "../../test-support/http.js";

/** The per-launch loopback token the desktop profile accepts (ADR-046). */
const LOOPBACK_TOKEN = "l".repeat(32);

const KEY = "sk-openai-route-secret-4242";
/** The OpenRouter token endpoint from contracts/providers.yaml, which the sign-in exchanges the code at. */
const OPENROUTER_KEYS_URL = "https://openrouter.ai/api/v1/auth/keys";

let current: TestApp | undefined;
const boot = (options: TestAppOptions = {}): TestApp => (current = createTestApp(options));
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

const call = (
  app: TestApp["app"],
  method: string,
  path: string,
  body?: unknown,
): Promise<JsonResult> =>
  sendJson(app, {
    method,
    path: `/v1/settings/providers${path}`,
    ...(body === undefined ? {} : { body }),
  });

const items = (result: JsonResult): Record<string, unknown>[] =>
  bodyOf(result).items as Record<string, unknown>[];

describe("provider connections", () => {
  it("lists a stored key without exposing it, picks a model per tier and deletes it", async () => {
    const { app } = boot();
    expect((await call(app, "PUT", "", { provider: "openai", apiKey: KEY })).status).toBe(204);
    const listed = await call(app, "GET", "");
    expect(items(listed)[0]).toMatchObject({
      provider: "openai",
      auth: { method: "api_key" },
      last4: "4242",
      status: "untested",
    });
    expect(JSON.stringify(listed.body)).not.toContain(KEY);
    const picked = await call(app, "PUT", "/openai/models", { advanced: "gpt-5" });
    expect(picked.status).toBe(200);
    expect(bodyOf(picked)).toMatchObject({ tiers: { advanced: { selected: "gpt-5" } } });
    expect((await call(app, "PUT", "/openai/models", { economy: "gpt-5" })).status).toBe(422);
    expect((await call(app, "DELETE", "/openai")).status).toBe(204);
    expect(items(await call(app, "GET", ""))).toEqual([]);
    expect((await call(app, "DELETE", "/openai")).status).toBe(404);
  });

  it("refuses anonymous callers", async () => {
    const { app } = boot();
    const anonymous = await sendJson(app, {
      method: "GET",
      path: "/v1/settings/providers",
      anonymous: true,
    });
    expect(anonymous.status).toBe(401);
  });
});

describe("POST /v1/settings/providers/{provider}/test", () => {
  it("records a passing test and limits a learner to three a minute", async () => {
    const { app } = boot();
    await call(app, "PUT", "", { provider: "openai", apiKey: KEY });
    const first = await call(app, "POST", "/openai/test");
    expect(first.status).toBe(200);
    expect(bodyOf(first)).toMatchObject({ provider: "openai", status: "ok", model: "gpt-5" });
    expect(items(await call(app, "GET", ""))[0]).toMatchObject({ status: "ok" });
    await call(app, "POST", "/openai/test");
    await call(app, "POST", "/openai/test");
    const limited = await call(app, "POST", "/openai/test");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });

  it("reports a rejected key without writing it to the logs", async () => {
    const logged: unknown[] = [];
    const record = (fields: unknown, message: string) => logged.push({ fields, message });
    const logger: Logger = { debug: record, info: record, warn: record, error: record };
    const rejecting = createScriptedProvider({
      id: "openai",
      clock: systemClock,
      script: () => failAttempt(errorOf("auth")),
    });
    const { app } = boot({ logger, providers: new Map([["openai", rejecting]]) });
    await call(app, "PUT", "", { provider: "openai", apiKey: KEY });
    expect(bodyOf(await call(app, "POST", "/openai/test"))).toMatchObject({
      status: "auth_error",
      model: "gpt-5-mini",
    });
    expect(logged.length).toBeGreaterThan(0);
    expect(JSON.stringify(logged)).not.toContain(KEY);
  });

  it("refuses to test a speech provider", async () => {
    const { app } = boot();
    await call(app, "PUT", "", { provider: "deepgram", apiKey: "dg-route-key-0001" });
    expect((await call(app, "POST", "/deepgram/test")).status).toBe(422);
  });
});

function openRouter(respond: () => Response): {
  fetch: typeof fetch;
  bodies: Record<string, unknown>[];
} {
  const bodies: Record<string, unknown>[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== OPENROUTER_KEYS_URL) return Promise.reject(new Error(`unexpected fetch ${url}`));
    bodies.push(
      typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : {},
    );
    return Promise.resolve(respond());
  };
  return { fetch: fetchFn, bodies };
}

describe("OpenRouter OAuth", () => {
  it("connects OpenRouter with PKCE and stores the issued key as an oauth_pkce connection", async () => {
    const network = openRouter(() => Response.json({ key: "sk-or-v1-route-issued-9876" }));
    const { app } = boot({ oauthFetch: network.fetch });
    const started = await call(app, "POST", "/openrouter/oauth/start");
    expect(started.status).toBe(200);
    const authorize = new URL(String(bodyOf(started).authorizeUrl));
    expect(authorize.searchParams.get("callback_url")).toBe("http://localhost:5173/settings");
    expect(authorize.searchParams.get("code_challenge_method")).toBe("S256");
    const state = String(bodyOf(started).state);
    const connected = await call(app, "POST", "/openrouter/oauth/callback", {
      code: "code-1",
      state,
    });
    expect(connected.status).toBe(200);
    expect(bodyOf(connected)).toMatchObject({
      provider: "openrouter",
      auth: { method: "oauth_pkce" },
      last4: "9876",
    });
    expect(JSON.stringify(connected.body)).not.toContain("sk-or-v1-route-issued-9876");
    expect(network.bodies[0]).toMatchObject({ code: "code-1", code_challenge_method: "S256" });
    expect(
      (await call(app, "POST", "/openrouter/oauth/callback", { code: "code-1", state })).status,
    ).toBe(422);
  });

  it("answers 422 for another learner's state and 502 when OpenRouter issues no key", async () => {
    const network = openRouter(() => Response.json({ error: "bad code" }, { status: 400 }));
    const { app } = boot({ oauthFetch: network.fetch });
    const state = String(bodyOf(await call(app, "POST", "/openrouter/oauth/start")).state);
    const foreign = await sendJson(app, {
      method: "POST",
      path: "/v1/settings/providers/openrouter/oauth/callback",
      body: { code: "code-1", state },
      as: "learner-2",
    });
    expect(foreign.status).toBe(422);
    expect(network.bodies).toHaveLength(0);
    const fresh = String(bodyOf(await call(app, "POST", "/openrouter/oauth/start")).state);
    expect(
      (await call(app, "POST", "/openrouter/oauth/callback", { code: "code-1", state: fresh }))
        .status,
    ).toBe(502);
    expect(items(await call(app, "GET", ""))).toEqual([]);
  });
});

describe("provider runtime and keyless connections", () => {
  it("refuses a desktop-only local provider on the hosted deployment", async () => {
    const { app } = boot();
    expect((await call(app, "PUT", "", { provider: "ollama-local" })).status).toBe(422);
    expect(items(await call(app, "GET", ""))).toEqual([]);
  });

  it("stores a keyless local provider on the desktop without a key", async () => {
    // Memory replaces the storage, so the PGlite data dir named here is never opened.
    const { app } = boot({
      env: {
        APORIA_DESKTOP: "true",
        APORIA_PERSISTENCE: "pglite",
        APORIA_DATA_DIR: "/nonexistent-aporia-data",
        APORIA_LOOPBACK_TOKEN: LOOPBACK_TOKEN,
      },
      persistence: createMemoryPersistence({
        clock: appClock,
        ids: uuidGenerator,
        logger: silentLogger,
      }),
    });
    const desktop = (method: string, path: string, body?: unknown): Promise<JsonResult> =>
      sendJson(app, {
        method,
        path: `/v1/settings/providers${path}`,
        token: LOOPBACK_TOKEN,
        headers: { host: "127.0.0.1:8787" },
        ...(body === undefined ? {} : { body }),
      });
    expect((await desktop("PUT", "", { provider: "ollama-local" })).status).toBe(204);
    expect(items(await desktop("GET", ""))[0]).toMatchObject({
      provider: "ollama-local",
      auth: { method: "none" },
      last4: "",
    });
  });

  it("refuses a sign-in for a provider that declares none", async () => {
    const { app } = boot();
    expect((await call(app, "POST", "/anthropic/oauth/start")).status).toBe(422);
  });
});
