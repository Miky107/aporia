import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("applies defaults when the environment is empty", () => {
    expect(loadConfig({})).toEqual({ PORT: 3000, OTEL_ENABLED: false, LOG_LEVEL: "info" });
  });

  it("reads each setting from the environment", () => {
    expect(loadConfig({ PORT: "8080", OTEL_ENABLED: "true", LOG_LEVEL: "debug" })).toEqual({
      PORT: 8080,
      OTEL_ENABLED: true,
      LOG_LEVEL: "debug",
    });
  });

  it("reads OTEL_ENABLED=false as false", () => {
    expect(loadConfig({ OTEL_ENABLED: "false" }).OTEL_ENABLED).toBe(false);
  });

  it.each([{ PORT: "70000" }, { PORT: "abc" }, { LOG_LEVEL: "trace" }])("rejects %o", (env) => {
    expect(() => loadConfig(env)).toThrow();
  });
});
