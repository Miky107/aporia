import { describe, expect, it } from "vitest";
import { neutralModel, normalizeSpec } from "./normalize.js";
import { SLIDER_SUM } from "./fixture.js";

describe("normalizeSpec", () => {
  it("fills version 2 and a neutral model when they are absent", () => {
    const spec = normalizeSpec({ primitives: [{ type: "table", id: "t" }] });
    expect(spec).toEqual({
      version: "2",
      model: neutralModel(),
      primitives: [{ type: "table", id: "t" }],
    });
  });

  it("fills model.checks and the kind: function with an expression, custom without", () => {
    expect(normalizeSpec({ model: { expr: "x" }, primitives: [] })).toMatchObject({
      model: { kind: "function", expr: "x", checks: [] },
    });
    expect(normalizeSpec({ model: { params: {} }, primitives: [] })).toMatchObject({
      model: { kind: "custom", checks: [] },
    });
  });

  it("gives primitives without an id a free one, keeping the ids given", () => {
    const spec = normalizeSpec({
      primitives: [{ type: "a" }, { type: "b", id: "p2" }, { type: "c" }],
    }) as { primitives: { id: string }[] };
    expect(spec.primitives.map((p) => p.id)).toEqual(["p1", "p2", "p3"]);
  });

  it("takes a control's range and step from the param it sets", () => {
    const spec = normalizeSpec({
      model: { params: { n: { init: 1, range: [1, 9], step: 2 } } },
      primitives: [],
      interaction: [{ kind: "slider", label: "n", sets: "n" }],
    });
    expect(spec).toMatchObject({ interaction: [{ range: [1, 9], step: 2 }] });
  });

  it("changes nothing in a complete spec and passes non-objects through", () => {
    expect(normalizeSpec(SLIDER_SUM)).toEqual(SLIDER_SUM);
    expect(normalizeSpec("x")).toBe("x");
  });
});

describe("normalizeSpec — model domain and version", () => {
  it("gives a custom model without one the domain [0, 1], and keeps a given domain", () => {
    expect(
      normalizeSpec({ model: { kind: "custom", params: {}, checks: [] }, primitives: [] }),
    ).toMatchObject({
      model: { kind: "custom", domain: [0, 1] },
    });
    expect(
      normalizeSpec({ model: { kind: "custom", domain: [2, 5], checks: [] }, primitives: [] }),
    ).toMatchObject({
      model: { domain: [2, 5] },
    });
    const fn = normalizeSpec({ model: { expr: "x" }, primitives: [] }) as {
      model: Record<string, unknown>;
    };
    expect(fn.model["domain"]).toBeUndefined();
  });

  it("writes version 2 for a version 1 that uses v2 fields, and keeps a plain version 1", () => {
    const stepper = {
      version: "1",
      model: { kind: "custom", params: { step: { init: 0, range: [0, 5], step: 1 } }, checks: [] },
      primitives: [],
      interaction: [{ kind: "stepper", label: "Step", sets: "step" }],
    };
    expect(normalizeSpec(stepper)).toMatchObject({ version: "2" });
    expect(normalizeSpec({ ...stepper, interaction: undefined })).toMatchObject({ version: "2" });
    const plain = {
      version: "1",
      model: { kind: "function", expr: "x", checks: [] },
      primitives: [],
    };
    expect(normalizeSpec(plain)).toMatchObject({ version: "1" });
  });
});
