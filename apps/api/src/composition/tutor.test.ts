import type * as Tutor from "@aporia/tutor";
import { GUARDRAILS, PROFILES } from "@aporia/core/generated";
import { createModelRegistry, privacyForProfile, profileOf } from "@aporia/model-runtime";
import { describe, expect, it, vi } from "vitest";
import { buildCatalog, type ProfileName } from "./model-runtime.js";
import { composeTutor, tenancyFor, toMicroUsd } from "./tutor.js";

const created = vi.hoisted(() => ({ deps: [] as unknown[] }));

vi.mock("@aporia/tutor", async (importOriginal) => {
  const actual = await importOriginal<typeof Tutor>();
  return { ...actual, createTutor: (deps: unknown) => (created.deps.push(deps), {}) };
});

const SESSION_BUDGET = {
  limitMicroUsd: toMicroUsd(GUARDRAILS.budgets.sessionUsd),
  spentMicroUsd: 0,
  reservedMicroUsd: 0,
};

describe("tenancyFor", () => {
  it("runs the local profile in local mode under the privacy its contract admits", () => {
    expect(tenancyFor("local", PROFILES.local.allowPrivacy)).toEqual({
      mode: "local",
      privacy: "cloud",
      budget: SESSION_BUDGET,
    });
  });

  it("runs the cloud and default profiles in cloud mode", () => {
    expect(tenancyFor("cloud", PROFILES.cloud.allowPrivacy)).toEqual({
      mode: "cloud",
      privacy: "cloud",
      budget: SESSION_BUDGET,
    });
    expect(tenancyFor("default", PROFILES.default.allowPrivacy)).toEqual({
      mode: "cloud",
      privacy: "cloud",
      budget: SESSION_BUDGET,
    });
  });

  it("derives privacy from allowPrivacy, not from the profile name", () => {
    expect(tenancyFor("local", ["local"]).privacy).toBe("local_only");
  });

  it.each(Object.keys(PROFILES) as ProfileName[])(
    "gives profile %s candidates on the routing key its tenancy resolves to",
    (profile) => {
      const registry = createModelRegistry(buildCatalog({ profile }));
      if (!registry.ok) throw new Error(registry.error.join("; "));
      const tenancy = tenancyFor(profile, PROFILES[profile].allowPrivacy);
      expect(tenancy.privacy).toBe(privacyForProfile(PROFILES[profile].allowPrivacy));
      const tiers = Object.keys(registry.value.catalog.tiers) as (
        "economy" | "intermediate" | "advanced"
      )[];
      for (const tier of tiers) {
        expect(
          registry.value.candidates({
            tier,
            profile: profileOf(tenancy.mode),
            privacy: tenancy.privacy,
            needs: [],
          }).length,
        ).toBeGreaterThan(0);
      }
    },
  );
});

describe("composeTutor", () => {
  it("hands the tutor the turn limits stretched by the profile's timeoutScale", () => {
    composeTutor({
      runtime: {} as never,
      persistence: { tutor: {}, events: {} } as never,
      ids: { next: () => "id" },
      profile: "local",
      allowPrivacy: PROFILES.local.allowPrivacy,
      timeoutScale: 5,
    });
    expect(created.deps.at(-1)).toMatchObject({
      limits: { deadlineMs: 30_000, hardAbortMs: 40_000 },
    });
  });
});
