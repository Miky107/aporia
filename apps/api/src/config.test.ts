import { describe, expect, it } from "vitest";
import { DEV_JWT_SECRET, loadConfig } from "./config.js";

const MEMORY = { APORIA_PERSISTENCE: "memory" };

describe("loadConfig", () => {
  it("applies defaults for an in-memory environment", () => {
    const config = loadConfig(MEMORY);
    expect(config).toMatchObject({
      PORT: 3000,
      OTEL_ENABLED: false,
      LOG_LEVEL: "info",
      APORIA_PROFILE: "default",
      APORIA_GUARDRAILS_MODE: "enforce",
      APORIA_JWT_AUDIENCE: "aporia-api",
      APORIA_STREAM_HEARTBEAT_MS: 15_000,
      jwtSecret: DEV_JWT_SECRET,
    });
  });

  it("reads each setting from the environment", () => {
    const config = loadConfig({
      ...MEMORY,
      PORT: "8080",
      OTEL_ENABLED: "true",
      LOG_LEVEL: "debug",
      APORIA_PROFILE: "local",
      APORIA_GUARDRAILS_MODE: "shadow",
      APORIA_OPENAI_COMPATIBLE_BASE_URL: "http://localhost:1234/v1",
      APORIA_JWT_SECRET: "x".repeat(40),
    });
    expect(config).toMatchObject({ PORT: 8080, OTEL_ENABLED: true, LOG_LEVEL: "debug", APORIA_PROFILE: "local", jwtSecret: "x".repeat(40) });
  });

  it("treats blank values as unset", () => {
    expect(loadConfig({ ...MEMORY, APORIA_JWKS_URL: "", PORT: " " }).PORT).toBe(3000);
  });

  it("requires DATABASE_URL for the db backend", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/u);
    expect(loadConfig({ DATABASE_URL: "postgres://x" }).APORIA_PERSISTENCE).toBe("db");
  });

  it("does not fall back to the dev secret in production", () => {
    expect(() => loadConfig({ ...MEMORY, NODE_ENV: "production" })).toThrow(/APORIA_JWT_SECRET/u);
    expect(loadConfig({ ...MEMORY, NODE_ENV: "production", APORIA_JWKS_URL: "https://id.example/jwks" }).jwtSecret).toBeUndefined();
  });

  it.each([{ PORT: "70000" }, { PORT: "abc" }, { LOG_LEVEL: "trace" }, { APORIA_PROFILE: "x" }, { APORIA_JWT_SECRET: "short" }])(
    "rejects %o",
    (env) => {
      expect(() => loadConfig({ ...MEMORY, ...env })).toThrow();
    },
  );
});
