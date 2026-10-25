import { describe, expect, it } from "vitest";
import { riemannSpec } from "../test-fixtures.js";
import { controlsOf } from "../scene/visible.js";

const base = riemannSpec();
const v2 = (extra: Record<string, unknown>): Record<string, unknown> => {
  const rest = Object.fromEntries(
    Object.entries(base).filter(([key]) => key !== "interaction" && key !== "bindings"),
  );
  return { ...rest, ...extra };
};

describe("controlsOf", () => {
  it("draws a declared slider with its param's range and initial value", () => {
    const [control] = controlsOf(base);
    expect(control).toMatchObject({
      kind: "slider",
      param: "n",
      min: 1,
      max: 64,
      step: 1,
      init: 1,
    });
  });

  it("draws a v2 stepper with its stops without meaningless autoplay", () => {
    const spec = v2({
      model: { ...base.model, params: { n: { init: 4, range: [1, 8], step: 1 } } },
      interaction: [{ kind: "stepper", sets: "n", label: "rectangles", values: [1, 2, 4, 8] }],
    });
    const [control] = controlsOf(spec);
    expect(control).toMatchObject({
      kind: "stepper",
      param: "n",
      values: [1, 2, 4, 8],
      init: 4,
      playable: false,
    });
  });

  it("drops a control whose param nothing reads", () => {
    const spec = v2({
      model: { ...base.model, params: { line: { init: 0, range: [0, 1] } } },
      primitives: base.primitives.map((p) => (p.id === "r" ? { ...p, n: 4 } : p)),
      interaction: [{ kind: "slider", sets: "line", label: "line", range: [0, 1] }],
    });
    expect(controlsOf(spec)).toEqual([]);
  });

  it("returns nothing for an unparseable spec", () => {
    expect(controlsOf({ nope: true })).toEqual([]);
  });
});

describe("controlsOf — implied controls", () => {
  it("implies a control for a declared param with a range that the figure reads", () => {
    const spec = v2({
      model: { ...base.model, params: { n: { init: 4, range: [1, 12], step: 1 } } },
    });
    expect(controlsOf(spec)).toMatchObject([
      {
        kind: "stepper",
        param: "n",
        label: "",
        init: 4,
        values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      },
    ]);
  });

  it("names an implied control after a drag on the same param", () => {
    const spec = v2({
      model: { ...base.model, params: { n: { init: 4, range: [1, 12], step: 1 } } },
      interaction: [{ kind: "drag", sets: "n", label: "Rectangles", capture: "r" }],
    });
    expect(controlsOf(spec)).toMatchObject([{ param: "n", label: "Rectangles" }]);
  });

  it("draws no slider for the params of several drags or of a 2D drag", () => {
    const params = { n: { init: 4, range: [1, 12], step: 1 }, m: { init: 1, range: [0, 2] } };
    const drags = [
      { kind: "drag", sets: "n", label: "A", capture: "r" },
      { kind: "drag", sets: "m", label: "B", capture: "r" },
    ];
    const read = {
      type: "label-readout",
      id: "mm",
      value: "$m * $n",
      label: "mn",
      corner: "top-left",
    };
    const spec = v2({
      model: { ...base.model, params },
      primitives: [...base.primitives, read],
      interaction: drags,
    });
    expect(controlsOf(spec)).toEqual([]);
    const plane = v2({
      model: { ...base.model, params },
      primitives: [...base.primitives, read],
      interaction: [{ kind: "drag", sets: "n", setsY: "m", label: "A", capture: "r" }],
    });
    expect(controlsOf(plane)).toEqual([]);
  });

  it("draws no control for a param that only a readout repeating it reads", () => {
    const spec = v2({
      model: { ...base.model, params: { k: { init: 1, range: [0, 4], step: 1 } } },
      primitives: [
        ...base.primitives.map((p) => (p.id === "r" ? { ...p, n: 4 } : p)),
        { type: "label-readout", id: "kk", value: "$k", label: "k", corner: "top-left" },
      ],
      interaction: [{ kind: "stepper", sets: "k", label: "Stage" }],
    });
    expect(controlsOf(spec).map((c) => c.param)).not.toContain("k");
  });
});

it("preserves named representations as an accessible select, without autoplay", () => {
  const spec = v2({
    model: { ...base.model, params: { n: { init: 1, range: [0, 2], step: 1 } } },
    interaction: [
      { kind: "select", sets: "n", label: "Representation", values: ["Word", "Token", "Vector"] },
    ],
  });
  expect(controlsOf(spec)[0]).toMatchObject({
    kind: "select",
    values: [0, 1, 2],
    labels: ["Word", "Token", "Vector"],
    init: 1,
    playable: false,
  });
});

it("discovers native bare bindings and provides localized exact-input fallbacks", () => {
  const spec = v2({
    model: {
      kind: "custom",
      params: { p: { init: 0.35, range: [0.2, 0.6], owner: "reader" } },
      checks: [{ invariant: "1 == 1" }],
    },
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: {
          nodes: [
            {
              id: "world",
              kind: "space3d",
              scene: { pick: true, objects: [{ id: "part", shape: "box", position: ["p", 0, 0] }] },
              manipulate: [{ object: "part", axis: "x", param: "p", label: "Position" }],
            },
          ],
        },
      },
    ],
  });
  const [c] = controlsOf(spec);
  expect(c).toMatchObject({
    param: "p",
    label: "Position",
    precisionOnly: true,
    kind: "slider",
    init: 0.35,
  });
  expect(c?.step).toBe(0.001);
});

it("keeps cropped declared controls on the authoritative model grid", () => {
  const spec = v2({
    model: { ...base.model, params: { n: { init: 0.2, range: [0, 1], step: 0.1 } } },
    interaction: [
      { kind: "slider", sets: "n", label: "Quantity", range: [0.03, 0.35], step: 0.03 },
    ],
  });
  expect(controlsOf(spec)[0]).toMatchObject({ min: 0.1, max: 0.3, step: 0.1 });
});

it("preserves small scientific quantities in native fallback ranges and stops", () => {
  const spec = v2({
    model: {
      kind: "custom",
      params: { p: { init: 3e-9, range: [0, 1e-8], step: 1e-9, owner: "reader" } },
      checks: [{ invariant: "1 == 1" }],
    },
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: {
          nodes: [{ id: "point", kind: "circle", x: "p", label: "Position", drag: { x: "p" } }],
        },
      },
    ],
  });
  expect(controlsOf(spec)[0]).toMatchObject({
    min: 0,
    max: 1e-8,
    step: 1e-9,
    init: 3e-9,
    precisionOnly: true,
  });
});
