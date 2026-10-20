import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { boundedChain, chainIds, directPrereqs } from "./closure/chain.js";
import { detectStuck, minimalFailedPrereq } from "./closure/stuck.js";
import type { PrereqState } from "./closure/types.js";
import { candidacy } from "./frontier/candidacy.js";
import { affectedConcepts, recomputeFrontier } from "./frontier/recompute.js";
import { emptyMastery } from "./mastery/update.js";
import type { MasteryRow, MasteryState } from "./mastery/types.js";
import { edgeAcceptsKinds, EXCERPT_ROW_BUDGET, isEdgeKind, isNodeKind } from "./kinds.js";
import { nodeId, uuidv5 } from "./ids.js";

const states: MasteryState[] = ["not_introduced", "introduced", "practiced", "needs_review", "demonstrated", "consolidated"];
const rows = (entries: [string, MasteryState][]): Map<string, MasteryRow> => new Map(entries.map(([id, state]) => [id, { ...emptyMastery(id), state }]));

describe("candidacy", () => {
  it("requires practiced prerequisites, allows one introduced stretch, excludes mastered concepts", () => {
    expect(candidacy(rows([["a", "practiced"]]), "x", ["a"])).toEqual({ stretch: false });
    expect(candidacy(rows([["a", "introduced"]]), "x", ["a"])).toEqual({ stretch: true });
    expect(candidacy(rows([]), "x", ["a"])).toBeNull();
    expect(candidacy(rows([["a", "introduced"], ["b", "introduced"]]), "x", ["a", "b"])).toBeNull();
    expect(candidacy(rows([["x", "demonstrated"]]), "x", [])).toBeNull();
    expect(candidacy(rows([]), "x", [])).toEqual({ stretch: false });
  });

  it("property: a candidate never has two weak prerequisites nor is demonstrated", () => {
    fc.assert(fc.property(fc.array(fc.constantFrom(...states), { maxLength: 5 }), fc.constantFrom(...states), (prereqStates, own) => {
      const ids = prereqStates.map((_, i) => `p${String(i)}`);
      const view = rows([["x", own], ...ids.map((id, i): [string, MasteryState] => [id, prereqStates[i] ?? "not_introduced"])]);
      const result = candidacy(view, "x", ids);
      if (result !== null) {
        expect(["demonstrated", "consolidated"]).not.toContain(own);
        const weak = prereqStates.filter((s) => s === "not_introduced" || s === "introduced");
        expect(weak.length).toBeLessThanOrEqual(1);
        expect(result.stretch).toBe(weak.length === 1);
      }
    }));
  });
});

describe("recomputeFrontier", () => {
  const scope = new Map([["a", { authorOrder: 0, mandatory: true, unlocks: 1 }], ["b", { authorOrder: 1, mandatory: false, unlocks: 0 }]]);
  const context = { learnerId: "l", contractId: "c", scope, prereqs: new Map([["b", ["a"]]]), maxUnlocks: 1, threadKns: new Set<string>() };

  it("upserts candidates, drops the rest, and ignores out-of-scope concepts", () => {
    const deltas = recomputeFrontier(context, rows([["a", "practiced"]]), ["a", "b", "zzz"]);
    const ops = Object.fromEntries(deltas.map((d) => [(d as { knId: string }).knId, d.op]));
    expect(ops).toEqual({ a: "UpsertFrontier", b: "UpsertFrontier" });
    const after = recomputeFrontier(context, rows([["a", "demonstrated"]]), ["a"]);
    expect(after.map((d) => d.op)).toEqual(["DropFrontier"]);
  });

  it("emits nothing without a contract and touches only affected concepts", () => {
    expect(recomputeFrontier({ ...context, contractId: null }, rows([]), ["a"])).toEqual([]);
    const affected = affectedConcepts(["a"], new Map([["a", ["b", "c"]]]));
    expect(new Set(affected)).toEqual(new Set(["a", "b", "c"]));
  });

  it("property: affected set is the touched plus direct dependents, without duplicates", () => {
    fc.assert(fc.property(fc.uniqueArray(fc.string({ minLength: 1, maxLength: 3 }), { maxLength: 6 }), (ids) => {
      const dependents = new Map(ids.map((id) => [id, ids]));
      const affected = affectedConcepts(ids, dependents);
      expect(new Set(affected).size).toBe(affected.length);
      expect(affected.length).toBeLessThanOrEqual(ids.length);
    }));
  });
});

describe("closure chain", () => {
  it("keeps the nearest depth, bounds depth and size, and orders deterministically", () => {
    const entries = [{ knId: "b", depth: 2 }, { knId: "a", depth: 1 }, { knId: "b", depth: 1 }, { knId: "z", depth: 5 }];
    expect(boundedChain(entries, 8, 3)).toEqual([{ knId: "a", depth: 1 }, { knId: "b", depth: 1 }]);
    expect(chainIds(entries, 1, 3)).toEqual(["a"]);
    expect(directPrereqs(entries)).toEqual(["a", "b"]);
  });

  it("property: result respects limit and maxDepth and is stable under shuffling", () => {
    const entry = fc.record({ knId: fc.constantFrom("a", "b", "c", "d"), depth: fc.integer({ min: 1, max: 6 }) });
    fc.assert(fc.property(fc.array(entry, { maxLength: 20 }), fc.integer({ min: 1, max: 8 }), (entries, limit) => {
      const out = boundedChain(entries, limit, 3);
      expect(out.length).toBeLessThanOrEqual(limit);
      expect(out.every((e) => e.depth <= 3)).toBe(true);
      expect(boundedChain([...entries].reverse(), limit, 3)).toEqual(out);
    }));
  });
});

describe("stuck", () => {
  const now = new Date("2026-03-10T00:00:00Z");
  const state = (knId: string, depth: number, estimate: number, recentTension = 0): PrereqState => ({ knId, depth, estimate, recentTension, touchedAt: now });

  it("picks the deepest-minimal failed ancestor and ignores healthy ones", () => {
    expect(minimalFailedPrereq([state("a", 2, 0.2), state("b", 1, 0.9)], now)).toBe("a");
    expect(minimalFailedPrereq([state("a", 1, 0.9), state("b", 2, 0.8)], now)).toBeNull();
    expect(minimalFailedPrereq([state("a", 1, 0.9, 1)], now)).toBe("a");
  });

  it("requires the stuck counter threshold", () => {
    expect(detectStuck("k", 1, [state("a", 1, 0.1)], now)).toBeNull();
    expect(detectStuck("k", 2, [state("a", 1, 0.1)], now)).toMatchObject({ knId: "k", minimalFailedPrereq: "a" });
  });
});

describe("kinds and ids", () => {
  it("validates kinds, edge endpoints, and derives deterministic uuids", () => {
    expect(isNodeKind("evidence")).toBe(true);
    expect(isNodeKind("nope")).toBe(false);
    expect(isEdgeKind("holds")).toBe(true);
    expect(isEdgeKind("nope")).toBe(false);
    expect(edgeAcceptsKinds("evidences", "evidence", "evidence")).toBeTypeOf("boolean");
    expect(EXCERPT_ROW_BUDGET).toBe(29);
    expect(nodeId("e", 1)).toBe(nodeId("e", 1));
    expect(nodeId("e", 1)).not.toBe(nodeId("e", 2));
    expect(uuidv5("x")).toMatch(/^[0-9a-f-]{36}$/);
  });
});
