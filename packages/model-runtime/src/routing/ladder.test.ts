import { TIER_DEGRADES_TO } from "@aporia/core/generated";
import { describe, expect, it } from "vitest";
import { TIER_ORDER, type Tier } from "../domain/ids.js";
import type { ModelEntry } from "../registry/catalog-schema.js";
import { makeEntry } from "../registry/test-fixtures.js";
import {
  createLadderWalker,
  DEFAULT_LADDER,
  type FallbackLadder,
  type LadderPick,
} from "./ladder.js";

const m = (id: string): ModelEntry => makeEntry(id);
const table =
  (t: Partial<Record<Tier, string[]>>) =>
  (tier: Tier): readonly ModelEntry[] =>
    (t[tier] ?? []).map(m);

function drain(
  ladder: FallbackLadder,
  start: Tier,
  lookup: (t: Tier) => readonly ModelEntry[],
): string[] {
  const walker = createLadderWalker(ladder, start, lookup);
  const picks: LadderPick[] = [];
  for (let p = walker.next(); p; p = walker.next()) picks.push(p);
  return picks.map((p) => `${p.model.id}${p.degraded ? "*" : ""}`);
}

describe("ladder walker — candidates and tier chain", () => {
  it("offers same-tier candidates first, then lower tiers flagged degraded", () => {
    const lookup = table({ advanced: ["a1", "a2"], intermediate: ["i1"], economy: ["e1"] });
    expect(drain(DEFAULT_LADDER, "advanced", lookup)).toEqual(["a1", "a2", "i1*"]);
  });

  it("only goes one tier down per tier-down step", () => {
    const lookup = table({ advanced: ["a1"], intermediate: [], economy: ["e1"] });
    expect(drain(DEFAULT_LADDER, "advanced", lookup)).toEqual(["a1"]);
    const twice: FallbackLadder = [
      DEFAULT_LADDER[0] as never,
      DEFAULT_LADDER[1] as never,
      DEFAULT_LADDER[1] as never,
      DEFAULT_LADDER[2] as never,
    ];
    expect(drain(twice, "advanced", lookup)).toEqual(["a1", "e1*"]);
  });

  it("never offers the same model twice, even across tiers", () => {
    const lookup = table({ advanced: ["x", "y"], intermediate: ["y", "z"] });
    expect(drain(DEFAULT_LADDER, "advanced", lookup)).toEqual(["x", "y", "z*"]);
  });

  it("has no tier below economy", () => {
    expect(drain(DEFAULT_LADDER, "economy", table({ economy: ["e1", "e2"] }))).toEqual([
      "e1",
      "e2",
    ]);
  });

  it("walks the same tier chain that contracts/models.yaml declares as degradesTo", () => {
    TIER_ORDER.forEach((tier, i) => {
      expect(TIER_DEGRADES_TO[tier]).toBe(TIER_ORDER[i + 1] ?? null);
    });
  });
});

describe("ladder walker — termination and laziness", () => {
  it("returns undefined once exhausted and stays exhausted", () => {
    const walker = createLadderWalker(DEFAULT_LADDER, "advanced", table({ advanced: ["a"] }));
    expect(walker.next()?.model.id).toBe("a");
    expect(walker.next()).toBeUndefined();
    expect(walker.next()).toBeUndefined();
  });

  it("stops at give-up even if later steps exist", () => {
    const ladder: FallbackLadder = [
      { kind: "give-up", reason: "socratic_text" },
      { kind: "same-tier", providers: "untried" },
    ];
    expect(drain(ladder, "advanced", table({ advanced: ["a"] }))).toEqual([]);
  });

  it("handles an empty ladder and empty lookups", () => {
    expect(drain([], "advanced", table({ advanced: ["a"] }))).toEqual([]);
    expect(drain(DEFAULT_LADDER, "advanced", table({}))).toEqual([]);
  });

  it("looks tiers up lazily, once per step", () => {
    const calls: Tier[] = [];
    const lookup = (t: Tier): readonly ModelEntry[] => {
      calls.push(t);
      return t === "advanced" ? [m("a")] : [m("i")];
    };
    const walker = createLadderWalker(DEFAULT_LADDER, "advanced", lookup);
    expect(calls).toEqual([]);
    walker.next();
    expect(calls).toEqual(["advanced"]);
    walker.next();
    expect(calls).toEqual(["advanced", "intermediate"]);
    walker.next();
    expect(calls).toEqual(["advanced", "intermediate"]);
  });
});
