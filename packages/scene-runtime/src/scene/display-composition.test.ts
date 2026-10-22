import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { displayProblems } from "./display.js";

beforeAll(loadAllRenderers);
const grid = { type: "grid", id: "g", rows: 2, cols: 2 };
const heat = {
  type: "matrix-heat",
  id: "m",
  on: "g",
  values: [
    [6, 0],
    [0, 35],
  ],
};
const table = {
  type: "table",
  id: "t",
  columns: [{ key: "value", label: "Result" }],
  rows: [{ value: 6 }],
};
const spec = (layout?: unknown) => ({
  version: "2",
  model: { kind: "custom", checks: [] },
  primitives: [grid, heat, table],
  ...(layout === undefined ? {} : { layout }),
});
const overlaps = (input: unknown) =>
  displayProblems(input).filter((p) => p.code === "view_overlap");

describe("independent views", () => {
  it("rejects the matrix heatmap behind a table from the reported failure", () => {
    expect(overlaps(spec()).map((p) => p.message)).toEqual([
      expect.stringContaining("table t and grid g"),
      expect.stringContaining("table t and matrix-heat m"),
    ]);
  });
  it("allows a heatmap on its own grid", () => {
    expect(overlaps({ ...spec(), primitives: [grid, heat] })).toEqual([]);
  });
  it("allows the table beside the matrix, including unlisted primitives defaulting to the first region", () => {
    expect(
      overlaps(
        spec({
          arrange: "row",
          regions: [
            { id: "matrix", primitives: ["g", "m"] },
            { id: "results", primitives: ["t"] },
          ],
        }),
      ),
    ).toEqual([]);
    expect(
      overlaps(
        spec({
          arrange: "row",
          regions: [
            { id: "matrix", primitives: ["g"] },
            { id: "results", primitives: ["t"] },
          ],
        }),
      ),
    ).toEqual([]);
  });
});
