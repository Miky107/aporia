import { describe, expect, it } from "vitest";
import {
  LinkDecisionError,
  canonicalKeyOf,
  cosine,
  decideLink,
  isCanonicalKey,
  isVisibleToTutor,
  linkViolations,
  orderedPair,
  pairKey,
  suggestLinks,
  type ConceptVector,
} from "./index.js";

describe("canonicalKeyOf", () => {
  it("folds accents, case and punctuation into a slug", () => {
    expect(canonicalKeyOf("Función cuadrática")).toBe("funcion-cuadratica");
    expect(canonicalKeyOf("  Energía libre de unión!  ")).toBe("energia-libre-de-union");
    expect(canonicalKeyOf("Bayes' theorem")).toBe("bayes-theorem");
  });

  it("returns null when no usable character remains", () => {
    expect(canonicalKeyOf("¿¡ ?!")).toBeNull();
    expect(canonicalKeyOf("")).toBeNull();
  });

  it("truncates to the maximum length without a trailing dash", () => {
    const key = canonicalKeyOf(`${"a".repeat(63)} b`);
    expect(key).toBe("a".repeat(63));
    expect(isCanonicalKey(key ?? "")).toBe(true);
  });

  it("accepts only lowercase slugs in isCanonicalKey", () => {
    expect(isCanonicalKey("bayes-theorem")).toBe(true);
    expect(isCanonicalKey("Bayes")).toBe(false);
    expect(isCanonicalKey("a--b")).toBe(false);
    expect(isCanonicalKey("-a")).toBe(false);
    expect(isCanonicalKey("a".repeat(65))).toBe(false);
  });
});

describe("link pairs and violations", () => {
  it("orders symmetric relations so each pair has one row", () => {
    expect(orderedPair("same_concept", "b", "a")).toEqual({ nodeA: "a", nodeB: "b" });
    expect(orderedPair("prerequisite", "b", "a")).toEqual({ nodeA: "b", nodeB: "a" });
    expect(pairKey({ relation: "contrasts_with", nodeA: "a", nodeB: "b" })).toBe(
      "contrasts_with|a|b",
    );
  });

  it("requires a mapping for analogies and rejects self links", () => {
    expect(linkViolations({ relation: "analogy", nodeA: "a", nodeB: "b", mapping: null })).toEqual([
      "analogy_needs_mapping",
    ]);
    expect(linkViolations({ relation: "analogy", nodeA: "a", nodeB: "b", mapping: "  " })).toEqual([
      "analogy_needs_mapping",
    ]);
    expect(
      linkViolations({ relation: "analogy", nodeA: "a", nodeB: "b", mapping: "energy as cost" }),
    ).toEqual([]);
    expect(
      linkViolations({ relation: "same_concept", nodeA: "a", nodeB: "a", mapping: null }),
    ).toEqual(["self_link"]);
  });
});

describe("decideLink", () => {
  it("lets only the person confirm a suggested link", () => {
    expect(decideLink("suggested", "confirmed", "person")).toBe("confirmed");
    expect(() => decideLink("suggested", "confirmed", "system")).toThrow(LinkDecisionError);
    expect(decideLink("suggested", "rejected", "system")).toBe("rejected");
  });

  it("refuses to move a decided link, so a replayed decision cannot flip it", () => {
    expect(() => decideLink("confirmed", "rejected", "person")).toThrow(/not_suggested/);
    expect(() => decideLink("rejected", "confirmed", "person")).toThrow(LinkDecisionError);
  });

  it("shows only confirmed links to the tutor", () => {
    expect(isVisibleToTutor("confirmed")).toBe(true);
    expect(isVisibleToTutor("suggested")).toBe(false);
    expect(isVisibleToTutor("rejected")).toBe(false);
  });
});

describe("cosine and suggestLinks", () => {
  const none = new Set<string>();
  const query = { conceptId: "q", threadId: "t1", vector: [1, 0] };

  it("computes cosine similarity and treats zero vectors as no similarity", () => {
    expect(cosine([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBeCloseTo(0);
    expect(cosine([0, 0], [1, 0])).toBe(0);
    expect(() => cosine([1], [1, 0])).toThrow(RangeError);
  });

  it("suggests only cross-thread candidates above the threshold, best first, capped at k", () => {
    const pool: ConceptVector[] = [
      { conceptId: "same-thread", threadIds: ["t1"], vector: [1, 0] },
      { conceptId: "cross-a", threadIds: ["t2"], vector: [0.9, 0.1] },
      { conceptId: "cross-b", threadIds: ["t1", "t3"], vector: [1, 0.1] },
      { conceptId: "weak", threadIds: ["t2"], vector: [0, 1] },
      { conceptId: "q", threadIds: ["t2"], vector: [1, 0] },
    ];
    const result = suggestLinks(query, pool, { threshold: 0.5, k: 1, excluded: none });
    expect(result.map((s) => s.conceptId)).toEqual(["cross-b"]);
    const all = suggestLinks(query, pool, { threshold: 0.5, k: 5, excluded: none });
    expect(all.map((s) => s.conceptId)).toEqual(["cross-b", "cross-a"]);
  });

  it("never re-suggests excluded (rejected or linked) concepts", () => {
    const pool: ConceptVector[] = [{ conceptId: "rejected", threadIds: ["t2"], vector: [1, 0] }];
    expect(
      suggestLinks(query, pool, { threshold: 0.5, k: 5, excluded: new Set(["rejected"]) }),
    ).toEqual([]);
  });

  it("breaks score ties by concept id for determinism", () => {
    const pool: ConceptVector[] = [
      { conceptId: "b", threadIds: ["t2"], vector: [1, 0] },
      { conceptId: "a", threadIds: ["t2"], vector: [1, 0] },
    ];
    expect(
      suggestLinks(query, pool, { threshold: 0, k: 2, excluded: none }).map((s) => s.conceptId),
    ).toEqual(["a", "b"]);
  });

  it("rejects invalid k and threshold", () => {
    expect(() => suggestLinks(query, [], { threshold: 0.5, k: -1, excluded: none })).toThrow(
      RangeError,
    );
    expect(() => suggestLinks(query, [], { threshold: 1.5, k: 1, excluded: none })).toThrow(
      RangeError,
    );
  });
});
