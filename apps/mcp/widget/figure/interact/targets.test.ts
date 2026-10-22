import type { SceneControl } from "@aporia/scene-runtime";
import { describe, expect, it } from "vitest";
import { draggablesOf, neighboursOf, nodeOfKey, snapped, stepOfTap } from "./targets.js";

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
