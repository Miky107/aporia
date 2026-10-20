import { describe, expect, it } from "vitest";
import type { LadderWalker } from "./ladder.js";
import { createModelRegistry, type ModelRegistry } from "../registry/models.js";
import { makeCatalog, makeContract, makeCtx, makeEntry } from "../registry/test-fixtures.js";
import { DEFAULT_LADDER } from "./ladder.js";
import { profileOf, routeTask } from "./route.js";

function registry(): ModelRegistry {
  const models = [
    makeEntry("adv-cloud", { capabilities: ["text_reasoning", "structured_output"] }),
    makeEntry("adv-plain", { capabilities: ["text_reasoning"] }),
    makeEntry("int-local", { capabilities: ["text_reasoning", "structured_output"], privacy: "local" }),
    makeEntry("eco-local", { capabilities: ["text_reasoning"], privacy: "local" }),
    makeEntry("eco-cloud", { capabilities: ["text_reasoning"] }),
  ];
  const r = createModelRegistry(
    makeCatalog(models, {
      advanced: { cloud: ["adv-cloud", "adv-plain"], dev: ["int-local"] },
      intermediate: { cloud: ["int-local"], dev: ["int-local"] },
      economy: { cloud: ["eco-cloud", "eco-local"], dev: ["eco-local"] },
    }),
  );
  if (!r.ok) throw new Error(r.error.join(";"));
  return r.value;
}

function drain(w: LadderWalker): string[] {
  const out: string[] = [];
  for (let p = w.next(); p; p = w.next()) out.push(`${p.model.id}${p.degraded ? "*" : ""}`);
  return out;
}

describe("profileOf", () => {
  it("maps local tenancy to dev and everything else to cloud", () => {
    expect(profileOf("local")).toBe("dev");
    expect(profileOf("cloud")).toBe("cloud");
    expect(profileOf("byok")).toBe("cloud");
  });
});

describe("routeTask", () => {
  it("filters by needs and starts at the contract tier, then degrades", () => {
    const contract = makeContract({ costTier: "advanced", needs: ["text_reasoning", "structured_output"] });
    expect(drain(routeTask(registry(), contract, makeCtx("cloud", "cloud"), DEFAULT_LADDER))).toEqual(["adv-cloud", "int-local*"]);
  });

  it("includes every capable candidate when needs are minimal", () => {
    const contract = makeContract({ costTier: "advanced", needs: [] });
    expect(drain(routeTask(registry(), contract, makeCtx("byok", "cloud"), DEFAULT_LADDER))).toEqual(["adv-cloud", "adv-plain", "int-local*"]);
  });

  it("local tenancy uses the dev profile", () => {
    const contract = makeContract({ costTier: "advanced", needs: [] });
    expect(drain(routeTask(registry(), contract, makeCtx("local", "cloud"), DEFAULT_LADDER))).toEqual(["int-local", "eco-local"].slice(0, 1));
  });

  it("local_only privacy never routes to a cloud model at any tier", () => {
    const contract = makeContract({ costTier: "advanced", needs: [] });
    const picks = drain(routeTask(registry(), contract, makeCtx("cloud", "local_only"), DEFAULT_LADDER));
    expect(picks).toEqual(["int-local*"]);
    const eco = makeContract({ costTier: "economy", needs: [] });
    expect(drain(routeTask(registry(), eco, makeCtx("cloud", "local_only"), DEFAULT_LADDER))).toEqual(["eco-local"]);
  });

  it("yields nothing when no model has the needed capability", () => {
    const contract = makeContract({ needs: ["vision"] });
    expect(drain(routeTask(registry(), contract, makeCtx("cloud", "cloud"), DEFAULT_LADDER))).toEqual([]);
  });
});
