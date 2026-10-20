import { describe, expect, it } from "vitest";
import type { Capability } from "../domain/capabilities.js";
import { createModelRegistry, toCapabilities, type ModelRegistry } from "./models.js";
import { makeCatalog, makeEntry } from "./test-fixtures.js";

const ALL: readonly Capability[] = ["text_reasoning", "structured_output", "tool_calling", "vision"];

function build(): ModelRegistry {
  const models = [
    makeEntry("c-basic", { capabilities: ["text_reasoning"] }),
    makeEntry("c-struct", { capabilities: ["text_reasoning", "structured_output"] }),
    makeEntry("c-full", { capabilities: [...ALL] }),
    makeEntry("l-struct", { capabilities: ["text_reasoning", "structured_output"], privacy: "local" }),
    makeEntry("l-basic", { capabilities: ["text_reasoning"], privacy: "local" }),
  ];
  const catalog = makeCatalog(models, {
    advanced: { cloud: ["c-full", "c-struct"], dev: ["l-struct"] },
    economy: { cloud: ["c-basic", "l-basic", "c-struct"], dev: ["l-basic", "l-struct"] },
  });
  const r = createModelRegistry(catalog);
  if (!r.ok) throw new Error(r.error.join(";"));
  return r.value;
}

const ids = (list: readonly { id: string }[]): string[] => list.map((e) => e.id);

describe("model registry", () => {
  it("rejects an invalid catalog with its problems", () => {
    const r = createModelRegistry(makeCatalog([makeEntry("a"), makeEntry("a")], {}));
    expect(r).toEqual({ ok: false, error: ["duplicate model id a"] });
  });

  it("looks models up by id", () => {
    const reg = build();
    expect(reg.get("c-full")?.id).toBe("c-full");
    expect(reg.get("missing")).toBeUndefined();
  });

  it("derives capabilities from features plus context window", () => {
    const entry = makeEntry("a", { contextWindow: 5000 });
    const caps = build().capabilitiesOf(entry);
    expect(caps).toEqual(toCapabilities(entry));
    expect(caps.contextWindow).toBe(5000);
    expect(caps.structuredOutput.jsonSchema).toBe("strict");
  });

  it("returns candidates in catalog order whose capabilities cover the needs", () => {
    const reg = build();
    const q = { tier: "economy", profile: "cloud", privacy: "cloud" } as const;
    expect(ids(reg.candidates({ ...q, needs: [] }))).toEqual(["c-basic", "l-basic", "c-struct"]);
    expect(ids(reg.candidates({ ...q, needs: ["structured_output"] }))).toEqual(["c-struct"]);
    expect(ids(reg.candidates({ ...q, needs: ["vision"] }))).toEqual([]);
  });

  it("treats needs as a set: order and duplicates do not matter", () => {
    const reg = build();
    const q = { tier: "advanced", profile: "cloud", privacy: "cloud" } as const;
    const a = reg.candidates({ ...q, needs: ["structured_output", "vision"] });
    const b = reg.candidates({ ...q, needs: ["vision", "structured_output", "vision"] });
    expect(ids(a)).toEqual(["c-full"]);
    expect(ids(b)).toEqual(["c-full"]);
  });

});

describe("model registry privacy and isolation", () => {
  it("local_only privacy never returns a cloud model", () => {
    const reg = build();
    for (const tier of ["advanced", "intermediate", "economy"] as const) {
      for (const profile of ["cloud", "dev"]) {
        for (const needs of [[], ["structured_output"], ALL] as const) {
          const list = reg.candidates({ tier, profile, privacy: "local_only", needs });
          expect(list.every((e) => e.privacy === "local")).toBe(true);
        }
      }
    }
    const q = { tier: "economy", profile: "cloud", privacy: "local_only", needs: [] } as const;
    expect(ids(build().candidates(q))).toEqual(["l-basic"]);
  });

  it("cloud privacy class includes local models too", () => {
    const list = build().candidates({ tier: "economy", profile: "dev", privacy: "cloud", needs: [] });
    expect(ids(list)).toEqual(["l-basic", "l-struct"]);
  });

  it("keeps tiers and profiles separate and returns empty for unknown ones", () => {
    const reg = build();
    expect(ids(reg.candidates({ tier: "advanced", profile: "dev", privacy: "cloud", needs: [] }))).toEqual(["l-struct"]);
    expect(reg.candidates({ tier: "intermediate", profile: "cloud", privacy: "cloud", needs: [] })).toEqual([]);
    expect(reg.candidates({ tier: "economy", profile: "nope", privacy: "cloud", needs: [] })).toEqual([]);
  });

  it("matches a brute-force subset filter for every need combination", () => {
    const reg = build();
    const tierList = ["c-basic", "l-basic", "c-struct"];
    for (let bits = 0; bits < 16; bits++) {
      const needs = ALL.filter((_, i) => (bits & (1 << i)) !== 0);
      const expected = tierList.filter((id) => needs.every((n) => reg.get(id)?.capabilities.includes(n)));
      const got = ids(reg.candidates({ tier: "economy", profile: "cloud", privacy: "cloud", needs }));
      expect(got).toEqual(expected);
    }
  });
});
