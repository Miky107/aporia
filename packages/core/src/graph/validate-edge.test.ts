import { describe, expect, it } from "vitest";
import { EDGE_KINDS } from "../../generated/graph.js";
import { validateEdge } from "./validate-edge.js";

const rules = (...args: Parameters<typeof validateEdge>): string[] =>
  validateEdge(...args).map((v) => v.rule);

describe("validateEdge", () => {
  it("accepts a same-layer edge between allowed kinds", () => {
    expect(
      validateEdge(
        { kind: "prerequisite", fromId: "a", toId: "b" },
        { from: "concept", to: "concept" },
      ),
    ).toEqual([]);
  });

  it("rejects endpoint kinds the contract does not allow", () => {
    expect(
      rules({ kind: "prerequisite", fromId: "a", toId: "b" }, { from: "moment", to: "concept" }),
    ).toEqual(["edge-endpoints"]);
    expect(
      rules({ kind: "prerequisite", fromId: "a", toId: "b" }, { from: "concept", to: "moment" }),
    ).toEqual(["edge-endpoints"]);
  });

  it("requires exactly one target, matching the edge layer", () => {
    const ctx = { from: "moment", to: "concept" } as const;
    expect(rules({ kind: "about", fromId: "a" }, ctx)).toEqual(["edge-target"]);
    expect(rules({ kind: "about", fromId: "a", toId: "b", toKnId: "c" }, ctx)).toEqual([
      "edge-target",
    ]);
    expect(rules({ kind: "about", fromId: "a", toId: "b" }, ctx)).toEqual(["edge-target"]);
    expect(rules({ kind: "about", fromId: "a", toKnId: "c" }, ctx)).toEqual([]);
    expect(
      rules({ kind: "prerequisite", fromId: "a", toKnId: "c" }, { from: "concept", to: "concept" }),
    ).toContain("edge-target");
  });

  it("rejects a prerequisite that closes a cycle, including a self loop", () => {
    const ctx = {
      from: "concept",
      to: "concept",
      sameKindEdges: [
        { fromId: "b", toId: "c" },
        { fromId: "c", toId: "a" },
      ],
    } as const;
    expect(rules({ kind: "prerequisite", fromId: "a", toId: "b" }, ctx)).toEqual(["edge-acyclic"]);
    expect(
      rules({ kind: "prerequisite", fromId: "a", toId: "a" }, { from: "concept", to: "concept" }),
    ).toEqual(["edge-acyclic"]);
    expect(rules({ kind: "prerequisite", fromId: "a", toId: "z" }, ctx)).toEqual([]);
  });

  it("skips the cycle check for kinds that are not acyclic", () => {
    const kind = (Object.keys(EDGE_KINDS) as (keyof typeof EDGE_KINDS)[]).find(
      (k) => EDGE_KINDS[k].acyclic !== true && EDGE_KINDS[k].layer !== "cross",
    );
    const def = EDGE_KINDS[kind as keyof typeof EDGE_KINDS];
    const ctx = {
      from: def.from[0],
      to: def.to[0],
      sameKindEdges: [{ fromId: "b", toId: "a" }],
    } as const;
    expect(
      rules({ kind: kind as keyof typeof EDGE_KINDS, fromId: "a", toId: "b" }, ctx as never),
    ).toEqual([]);
  });
});
