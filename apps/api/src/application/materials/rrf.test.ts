import { describe, expect, it } from "vitest";
import { fuseRanked } from "./rrf.js";
import { SEARCH_RRF_K } from "./limits.js";

describe("fuseRanked", () => {
  it("sums 1 / (k + rank) across lists", () => {
    const [top] = fuseRanked(
      [
        ["a", "b"],
        ["b", "a"],
      ],
      60,
    );
    expect(top?.id).toBe("a");
    expect(top?.score).toBeCloseTo(1 / 61 + 1 / 62, 12);
  });

  it("orders hits by fused score, best first", () => {
    const hits = fuseRanked(
      [
        ["x", "y"],
        ["y", "z"],
      ],
      60,
    );
    expect(hits.map((hit) => hit.id)).toEqual(["y", "x", "z"]);
  });

  it("breaks score ties by id ascending", () => {
    // a and b each sit at ranks 1 and 2, so their scores are equal and only the id order decides.
    const hits = fuseRanked(
      [
        ["b", "a"],
        ["a", "b"],
      ],
      60,
    );
    expect(hits.map((hit) => hit.id)).toEqual(["a", "b"]);
    expect(hits[0]?.score).toBe(hits[1]?.score);
  });

  it("gives equal scores to ids with the same rank multiset, whatever the list order", () => {
    const forward = fuseRanked([
      ["p", "q", "r"],
      ["r", "q", "p"],
      ["q", "p", "r"],
    ]);
    const reverse = fuseRanked([
      ["q", "p", "r"],
      ["r", "q", "p"],
      ["p", "q", "r"],
    ]);
    expect(forward).toEqual(reverse);
  });
});

describe("fuseRanked scoring", () => {
  it("uses SEARCH_RRF_K when no constant is given", () => {
    const [only] = fuseRanked([["a"]]);
    expect(only?.score).toBeCloseTo(1 / (SEARCH_RRF_K + 1), 12);
  });

  it("honours an explicit k", () => {
    const [only] = fuseRanked([["a"]], 0);
    expect(only?.score).toBe(1);
  });

  it("counts an id repeated in one list only at its first position", () => {
    const [only] = fuseRanked([["a", "a", "b"]], 60);
    expect(only?.score).toBeCloseTo(1 / 61, 12);
  });

  it("returns an empty array for no lists or empty lists", () => {
    expect(fuseRanked([])).toEqual([]);
    expect(fuseRanked([[], []])).toEqual([]);
  });
});
