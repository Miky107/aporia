import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRuntimeExecutorFromEnv, runtimeFromEnv } from "./index";
import { DEFAULT_PROFILE, profileFromEnv } from "./profile";
import { PROFILES } from "@aporia/core/generated";

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchSpy = vi.fn(() => Promise.reject(new Error("network is forbidden in this test")));
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("profileFromEnv", () => {
  it("defaults to local when unset or empty", () => {
    expect(DEFAULT_PROFILE).toBe("local");
    expect(profileFromEnv({})).toBe("local");
    expect(profileFromEnv({ APORIA_PROFILE: "" })).toBe("local");
  });

  it("honors an explicit profile", () => {
    expect(profileFromEnv({ APORIA_PROFILE: "dev" })).toBe("dev");
  });
});

describe("runtimeFromEnv", () => {
  it("defaults APORIA_PROFILE to local", () => {
    const env = runtimeFromEnv({});
    expect(env.profile).toBe("local");
    expect(typeof env.runtime.run).toBe("function");
  });

  it("honors every known explicit profile", () => {
    for (const profile of Object.keys(PROFILES)) {
      expect(runtimeFromEnv({ APORIA_PROFILE: profile }).profile).toBe(profile);
    }
  });

  it("rejects an unknown profile as a usage error", () => {
    expect(() => runtimeFromEnv({ APORIA_PROFILE: "nope" })).toThrow(/unknown APORIA_PROFILE "nope"/);
  });

  it("never makes network calls while building the runtime or executor", () => {
    runtimeFromEnv({});
    const executor = createRuntimeExecutorFromEnv({});
    expect(executor.name).toBe("runtime");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
