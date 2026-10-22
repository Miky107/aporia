import { beforeAll, expect, test } from "vitest";
import { controlsOf, createSceneInstance, displayProblems, loadAllRenderers } from "../index.js";
import { presentationProblems, presentationState } from "./index.js";
beforeAll(loadAllRenderers);
const spec = {
  version: "2",
  model: {
    kind: "custom",
    checks: [],
    params: { stage: { init: 0, range: [0, 2], owner: "agent" } },
  },
  primitives: [{ type: "label-readout", id: "value", label: "x", value: "$stage" }],
  presentation: {
    initial: "start",
    states: { start: { params: { stage: 0 } }, end: { params: { stage: 2 }, focus: ["value"] } },
  },
};
test("agent states do not create reader controls and remain available to the runtime", () => {
  expect(controlsOf(spec)).toEqual([]);
  const scene = createSceneInstance(spec);
  expect(scene.degradation.rung).toBe("none");
  expect(presentationState(spec, "end")?.params).toEqual({ stage: 2 });
});
test("rejects missing states, parameters and targets before publication", () => {
  const broken = {
    ...spec,
    presentation: {
      initial: "absent",
      states: {
        bad: {
          params: { missing: 1, stage: 8 },
          focus: ["gone"],
          cameras: { value: { objects: ["gone"] } },
        },
      },
    },
  };
  expect(presentationProblems(broken)).toHaveLength(6);
  expect(displayProblems(broken).length).toBeGreaterThan(0);
});

test("initial presentation values are rendered even outside an MCP host", () => {
  const input = { ...spec, presentation: { ...spec.presentation, initial: "end" } };
  expect(createSceneInstance(input).params.stage).toBe(2);
});
