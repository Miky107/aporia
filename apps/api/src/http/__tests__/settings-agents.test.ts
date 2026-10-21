import { acpGateway, cleanup } from "@aporia/agent-gateway/testing";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock as appClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";

/** The per-launch loopback token the desktop profile accepts (ADR-046). */
const LOOPBACK_TOKEN = "l".repeat(32);

let current: TestApp | undefined;
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
  await cleanup();
});

describe("GET /v1/settings/agents", () => {
  it("answers 404 on the hosted runtime, which never spawns agents", async () => {
    current = createTestApp();
    const result = await sendJson(current.app, { method: "GET", path: "/v1/settings/agents" });
    expect(result.status).toBe(404);
  });

  it("lists the coding agents detected on the desktop", async () => {
    current = createTestApp({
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
      agentGateway: acpGateway("echo"),
    });
    const result = await sendJson(current.app, {
      method: "GET",
      path: "/v1/settings/agents",
      token: LOOPBACK_TOKEN,
      headers: { host: "127.0.0.1:8787" },
    });
    expect(result.status).toBe(200);
    const items = bodyOf(result).items as { id: string; name: string }[];
    expect(items.map((item) => item.id).sort()).toEqual([
      "claude-code",
      "codex",
      "copilot",
      "gemini",
    ]);
    expect(items.every((item) => item.name === "Fixture agent")).toBe(true);
  });
});
