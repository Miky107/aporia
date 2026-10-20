import { describe, expect, it } from "vitest";
import { profileOf } from "@aporia/model-runtime";
import { setupProfile } from "../../../executors/runtime/profile";
import { driverTenancy } from "./runtime";

describe("driverTenancy", () => {
  it("runs cloud tenancy with the given privacy and no budget limit", () => {
    expect(driverTenancy("cloud")).toEqual({ mode: "cloud", privacy: "cloud", budget: { limitMicroUsd: null, spentMicroUsd: 0, reservedMicroUsd: 0 } });
  });

  it("finds the selected local profile's candidates under the key its tenancy resolves to", () => {
    const { registry } = setupProfile("local");
    const { mode, privacy } = driverTenancy("cloud");
    expect(registry.candidates({ tier: "economy", profile: profileOf(mode), privacy, needs: [] }).length).toBeGreaterThan(0);
  });
});
