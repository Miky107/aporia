import { expect, it, beforeAll } from "vitest";
import { preloadRenderers } from "@aporia/scene-runtime";
import { normalizeSpec } from "./normalize.js";
import { stageProblems } from "./stages.js";
beforeAll(async () => {
  await preloadRenderers(["stage"]);
});
const draft = (min: number, max: number) => ({
  model: {
    kind: "custom",
    params: { p: { init: 0, range: [-4, 4], owner: "reader" } },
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
            manipulate: [{ object: "part", axis: "x", param: "p", label: "Position", min, max }],
          },
        ],
      },
    },
  ],
});
it("rejects disjoint piece and model ranges before publication", () => {
  expect(stageProblems(normalizeSpec(draft(10, 20)))[0]?.message).toContain(
    "empty parameter range",
  );
  expect(stageProblems(normalizeSpec(draft(-1, 1)))).toEqual([]);
});
it("requires reader ownership for a native spatial gesture", () => {
  const spec = draft(-1, 1);
  spec.model.params.p.owner = "agent";
  expect(stageProblems(normalizeSpec(spec))[0]?.message).toContain("reader-owned");
});

it("rejects cropped ranges without a legal model grid stop", () => {
  const spec = draft(0.03, 0.09);
  Object.assign(spec.model.params.p, { range: [0, 1], step: 0.1 });
  expect(stageProblems(normalizeSpec(spec))[0]?.message).toContain("no legal grid stop");
  const good = draft(0.03, 0.35);
  Object.assign(good.model.params.p, { range: [0, 1], step: 0.1 });
  expect(stageProblems(normalizeSpec(good))).toEqual([]);
});
