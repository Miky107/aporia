import { describe, expect, it } from "vitest";

import { provenanceOf, withProvenance } from "./provenance.js";

describe("provenanceOf", () => {
  it("maps English synonyms to the contract values", () => {
    expect(provenanceOf("measurement")).toBe("measured");
    expect(provenanceOf(" Cited ")).toBe("source");
    expect(provenanceOf("calculated")).toBe("computed");
  });

  it("keeps contract values and unknown words as written", () => {
    expect(provenanceOf("assumed")).toBe("assumed");
    expect(provenanceOf("rumor")).toBe("rumor");
    expect(provenanceOf(3)).toBe(3);
  });
});

describe("withProvenance", () => {
  it("rewrites the rows of a table only", () => {
    const table = { type: "table", id: "t", rows: [{ a: 1, _prov: "estimated" }, { a: 2 }] };
    expect(withProvenance(table)).toEqual({
      type: "table",
      id: "t",
      rows: [{ a: 1, _prov: "assumed" }, { a: 2 }],
    });
    const other = { type: "axes", id: "ax", rows: [{ _prov: "measurement" }] };
    expect(withProvenance(other)).toBe(other);
  });
});
