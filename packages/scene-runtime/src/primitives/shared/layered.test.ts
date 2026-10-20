import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { layerGraph } from "./layered.js";

describe("layerGraph", () => {
  it("layers a DAG by longest path, in input order", () => {
    const { layers, broken } = layerGraph(["a", "b", "c", "d"], [["a", "c"], ["b", "c"], ["a", "d"], ["c", "d"]]);
    expect(layers).toEqual([["a", "b"], ["c"], ["d"]]);
    expect(broken).toBe(0);
  });

  it("breaks a cycle deterministically at the first node", () => {
    const first = layerGraph(["a", "b", "c"], [["a", "b"], ["b", "c"], ["c", "a"]]);
    expect(first.layers).toEqual([["a"], ["b"], ["c"]]);
    expect(first.broken).toBe(1);
    expect(layerGraph(["a", "b", "c"], [["a", "b"], ["b", "c"], ["c", "a"]])).toEqual(first);
  });

  it("ignores self loops, duplicates and unknown endpoints", () => {
    expect(layerGraph(["a", "b"], [["a", "a"], ["a", "b"], ["a", "b"], ["z", "a"]]).layers).toEqual([["a"], ["b"]]);
  });

  it("places every node exactly once for arbitrary graphs", () => {
    const ids = ["n0", "n1", "n2", "n3", "n4", "n5"];
    const edge = fc.tuple(fc.constantFrom(...ids), fc.constantFrom(...ids));
    fc.assert(
      fc.property(fc.array(edge, { maxLength: 30 }), (edges) => {
        const { layers } = layerGraph(ids, edges);
        expect(layers.flat().toSorted()).toEqual(ids);
      }),
    );
  });
});
