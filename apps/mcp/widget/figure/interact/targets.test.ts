import type { SceneControl } from "@aporia/scene-runtime";
import { describe, expect, it } from "vitest";
import {
  dragAxisOf,
  draggablesOf,
  neighboursOf,
  nodeOfKey,
  snapped,
  stepOfTap,
} from "./targets.js";

const graph = {
  primitives: [
    {
      type: "graph-nodes",
      id: "g",
      step: "$step",
      nodes: [{ id: "a", stage: 0 }, { id: "b", stage: 1 }, { id: "c" }],
      edges: [
        { from: "a", to: "b" },
        { from: "c", to: "a" },
      ],
    },
  ],
};

const slider: SceneControl = {
  id: "s",
  kind: "slider",
  param: "x0",
  label: "x₀",
  min: 0,
  max: 4,
  step: 0.5,
  values: [],
  init: 1,
  playable: false,
};

describe("direct manipulation targets", () => {
  it("finds a node's neighbours both ways, and the stage a tap steps to", () => {
    expect(nodeOfKey("node:a")).toBe("a");
    expect(nodeOfKey("edge:a>b")).toBeUndefined();
    expect(neighboursOf(graph, "g", "a")).toEqual(["b", "c"]);
    expect(stepOfTap(graph, "g", "b")).toEqual({ param: "step", value: 1 });
    expect(stepOfTap(graph, "g", "c")).toBeUndefined();
    expect(
      stepOfTap({ primitives: [{ ...graph.primitives[0], step: 2 }] }, "g", "b"),
    ).toBeUndefined();
  });

  it("drags declared captures and points bound to one slider param", () => {
    const spec = {
      primitives: [
        { type: "point", id: "p", at: { x: "$x0", y: "sqrt($x0)" } },
        { type: "point", id: "q", at: { x: 1, y: 1 } },
      ],
      interaction: [{ kind: "drag", capture: "p", sets: "x0", label: "Move" }],
    };
    expect(draggablesOf(spec, [slider])).toEqual([
      { target: "p", param: "x0", min: 0, max: 4, step: 0.5, label: "Move" },
    ]);
    expect(draggablesOf({ primitives: spec.primitives }, [slider])).toEqual([
      { target: "p", param: "x0", min: 0, max: 4, step: 0.5, label: "x₀" },
    ]);
  });

  it("snaps a dragged value to the grid and the range", () => {
    expect(snapped(slider, 1.3)).toBe(1.5);
    expect(snapped(slider, 9)).toBe(4);
    expect(snapped({ ...slider, step: 0 }, 2.34)).toBe(2.34);
  });
});

describe("2D drags and drags past the control cap", () => {
  it("drags a point in 2D when its x and y each read a slider param", () => {
    const sliderY = { ...slider, id: "t", param: "y0", label: "y₀", min: -1, max: 1, step: 0.1 };
    const spec = { primitives: [{ type: "point", id: "p", at: { x: "$x0", y: "2 * $y0" } }] };
    expect(draggablesOf(spec, [slider, sliderY])).toEqual([
      {
        target: "p",
        param: "x0",
        min: 0,
        max: 4,
        step: 0.5,
        label: "x₀",
        y: { param: "y0", min: -1, max: 1, step: 0.1 },
      },
    ]);
  });

  it("takes the model's range for a declared drag whose params have no control", () => {
    const spec = {
      model: {
        params: { a: { init: 0, range: [0, 10] }, b: { init: 1, range: [0, 2], step: 0.5 } },
      },
      primitives: [{ type: "point", id: "s1", at: { x: "$a", y: "$b" } }],
      interaction: [{ kind: "drag", capture: "s1", sets: "a", setsY: "b", label: "Shot 1" }],
    };
    expect(draggablesOf(spec, [])).toEqual([
      {
        target: "s1",
        param: "a",
        min: 0,
        max: 10,
        step: 0,
        label: "Shot 1",
        y: { param: "b", min: 0, max: 2, step: 0.5 },
      },
    ]);
    expect(dragAxisOf(draggablesOf(spec, []), "b")).toMatchObject({ min: 0, max: 2 });
    const unknown = { ...spec, interaction: [{ ...spec.interaction[0], setsY: "ghost" }] };
    expect(draggablesOf(unknown, [])).toEqual([]);
  });
});
it("registers native spatial piece quantities without adding visible controls", () => {
  const spec = {
    model: { params: { p: { init: 0, range: [-1, 1], step: 0.1 } } },
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: {
          nodes: [
            {
              id: "world",
              kind: "space3d",
              manipulate: [{ object: "part", axis: "x", param: "p", label: "Position" }],
            },
          ],
        },
      },
    ],
  };
  expect(draggablesOf(spec, [])).toEqual([
    { target: "s.world.part", param: "p", min: -1, max: 1, step: 0.1, label: "Position" },
  ]);
});
