import { MODELS, PROFILES, PROVIDERS } from "@aporia/core/generated";
import { catalogFromGenerated } from "@aporia/model-runtime";
import { describe, expect, it } from "vitest";
import { selectProfile, setupProfile } from "./profile.js";

const full = (profile: string) => catalogFromGenerated({ models: MODELS, providers: PROVIDERS, profiles: PROFILES }, { profile });

describe("selectProfile", () => {
  it("keeps the profile's timeoutScale when it narrows the catalog", () => {
    expect(selectProfile(full("local"), "local").timeoutScale).toBe(5);
    expect(selectProfile(full("default"), "default").timeoutScale).toBe(1);
  });
});

describe("setupProfile", () => {
  it("exposes the selected profile's latency scale on its catalog", () => {
    expect(setupProfile("local").catalog.timeoutScale).toBe(5);
    expect(setupProfile("default").catalog.timeoutScale).toBe(1);
  });
});
