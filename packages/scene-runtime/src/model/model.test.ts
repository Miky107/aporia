import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { riemannSpec } from "../test-fixtures.js";
import { createModel, sampleFunction } from "./index.js";

describe("createModel", () => {
  it("memoizes per model object and params", () => {
    const { model } = riemannSpec();
    expect(createModel(model, { n: 4 })).toBe(createModel(model, { n: 4 }));
    expect(createModel(model, { n: 4 })).not.toBe(createModel(model, { n: 5 }));
  });

  it("samples the expression, memoizing per range and count", () => {
    const m = createModel(riemannSpec().model, {});
    expect(m.sample([0, 1], 3).map((p) => p.y)).toEqual([0, 0.25, 1]);
    expect(m.sample([0, 1], 3)).toBe(m.sample([0, 1], 3));
    expect(m.fn?.(2)).toBe(4);
  });

  it("tabulates the sampled model", () => {
    const table = createModel(riemannSpec().model, {}).table();
    expect(table.columns.map((c) => c.key)).toEqual(["x", "y"]);
    expect(table.rows).toHaveLength(9);
  });

  it("models a dataset by interpolation and tabulates its own points", () => {
    const spec: SceneSpec["model"] = { kind: "dataset", data: { x: [0, 2], y: [0, 4] }, checks: [{ invariant: "true" }] };
    const m = createModel(spec, {});
    expect(m.fn?.(1)).toBe(2);
    expect(Number.isNaN(m.fn?.(3))).toBe(true);
    expect(m.table().rows).toEqual([{ x: 0, y: 0 }, { x: 2, y: 4 }]);
  });

  it("reads dataset rows and refuses to sample a model without expression", () => {
    const rows = createModel({ kind: "dataset", data: { rows: [{ x: 1, y: 2 }, { x: 0, y: 0 }] }, checks: [] }, {});
    expect(rows.fn?.(0.5)).toBe(1);
    const none = createModel({ kind: "graph", checks: [] }, {});
    expect(() => none.sample([0, 1], 3)).toThrow(/cannot be sampled/);
    expect(() => none.table()).toThrow(/domain/);
  });

  it("sampleFunction uses at least two points", () => {
    expect(sampleFunction((x) => x, [0, 1], 0)).toHaveLength(2);
  });
});
