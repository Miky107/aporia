import { describe, expect, it } from "vitest";
import { addedIds, identities } from "./added.js";

const table = (rows: object[]) => ({
  primitives: [{ type: "table", id: "tb", columns: [{ key: "a", label: "A" }], rows }],
});

describe("addedIds", () => {
  it("marks new rows without ids by index", () => {
    expect(addedIds(table([{ a: 1 }]), table([{ a: 1 }, { a: 2 }]))).toEqual(["tb.rows.1"]);
  });
  it("marks new children with ids and new primitives", () => {
    const before = { primitives: [{ type: "graph-nodes", id: "g", nodes: [{ id: "x" }] }] };
    const after = {
      primitives: [
        { type: "graph-nodes", id: "g", nodes: [{ id: "x" }, { id: "y" }] },
        { type: "label-readout", id: "r" },
      ],
    };
    expect(addedIds(before, after)).toEqual(["g.y", "r"]);
  });
  it("is empty for identical specs and tolerates junk", () => {
    expect(addedIds(table([{ a: 1 }]), table([{ a: 1 }]))).toEqual([]);
    expect([...identities("nope")]).toEqual([]);
    expect([...identities({ primitives: [{ type: "x" }, 3] })]).toEqual([]);
  });
});
