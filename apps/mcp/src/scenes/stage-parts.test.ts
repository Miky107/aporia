import { expect, it } from "vitest";
import { prepareStageResources, stageProblems } from "./stages.js";
const spec = (tex = "{{a}} + {{b}}") => ({
  primitives: [
    {
      id: "s",
      type: "stage",
      composition: {
        nodes: [
          { id: "formula", kind: "math", tex, parts: { a: "2", b: "3" } },
          { id: "link", kind: "arrow", from: { target: "formula.a" }, to: { target: "formula.b" } },
        ],
      },
    },
  ],
  presentation: {
    initial: "a",
    states: { a: {}, b: { objects: { "s.formula.a": { x: 25 } } } },
    transitions: [
      {
        from: "a",
        to: "b",
        clips: { kind: "tween", target: "s.formula.a", property: "x", to: 25, duration: 500 },
      },
    ],
  },
});
it("validates formula part anchors and their choreography after typesetting, before publication", async () => {
  expect(stageProblems(spec())).toEqual([]);
  await expect(prepareStageResources(spec())).resolves.toBeUndefined();
});
it("still refuses invalid deferred choreography before any figure can be published", async () => {
  const invalid = spec();
  invalid.presentation.transitions = invalid.presentation.transitions.map((t) => ({
    ...t,
    clips: { ...t.clips, to: 50 },
  }));
  await expect(prepareStageResources(invalid)).rejects.toThrow("does not reach");
});
it("refuses anchors without geometric ink instead of supplying a fictional position", async () => {
  const asset = '<svg viewBox="0 0 100 100"><text id="words">Hello</text></svg>';
  const scene = {
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: {
          nodes: [
            { id: "asset", kind: "svg", asset: "art", assetParts: ["words"] },
            { id: "marker", kind: "outline", source: "asset.words" },
          ],
        },
      },
    ],
  };
  expect(stageProblems(scene)).toEqual([]);
  await expect(
    prepareStageResources(scene, { art: `data:image/svg+xml;base64,${btoa(asset)}` }),
  ).rejects.toThrow("no measurable geometric ink");
});
it("checks actual two-dimensional geometry at each state's parameters", async () => {
  const scene = {
    model: {
      kind: "custom",
      params: { p: { init: 2, range: [1, 2] } },
      checks: [{ invariant: "1 == 1" }],
    },
    primitives: [
      {
        id: "s",
        type: "stage",
        composition: { nodes: [{ id: "shape", kind: "rect", width: "1 / ($p - 1)" }] },
      },
    ],
    presentation: { initial: "a", states: { a: {}, b: { params: { p: 1 } } } },
  };
  await expect(prepareStageResources(scene)).rejects.toThrow();
});
