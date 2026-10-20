import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRuntimeExecutorFromEnv, runtimeFromEnv } from "./index";
import { DEFAULT_PROFILE, profileFromEnv, setupProfile } from "./profile";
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

  it("exposes the selected profile's latency scale so the L2 driver can stretch turn limits", () => {
    expect(runtimeFromEnv({ APORIA_PROFILE: "local" }).timeoutScale).toBe(PROFILES.local.latency?.timeoutScale ?? 1);
    for (const profile of Object.keys(PROFILES)) {
      expect(runtimeFromEnv({ APORIA_PROFILE: profile }).timeoutScale).toBeGreaterThan(0);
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

describe("setupProfile routing", () => {
  it("admits the local profile under cloud privacy, because its contract allows cloud-hosted models", () => {
    expect(setupProfile("local").privacy).toBe("cloud");
  });

  it("routes the local profile under both the dev and cloud keys the tutor may ask for", () => {
    const { registry } = setupProfile("local");
    for (const profile of ["dev", "cloud"]) {
      expect(registry.candidates({ tier: "intermediate", profile, privacy: "cloud", needs: [] }).length).toBeGreaterThan(0);
    }
  });
});
