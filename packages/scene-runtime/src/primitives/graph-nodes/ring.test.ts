import { describe, expect, it } from "vitest";
import { renderScene, toSvgString } from "../../index.js";
import { loadAllRenderers } from "../../renderers.js";

const STAGES = [
  "Right atrium",
  "Right ventricle",
  "Pulmonary artery",
  "Lungs",
  "Pulmonary veins",
  "Left atrium",
  "Left ventricle",
  "Aorta",
  "Body",
];
const ids = STAGES.map((_, i) => `n${String(i)}`);

const cycleSpec = (step?: string) => ({
  version: "2",
  model: {
    kind: "graph",
    data: { nodes: ids.map((id) => ({ id })), links: [] },
    params: { step: { init: 2, range: [0, 8], step: 1 } },
    checks: [{ structure: "acyclic" }],
  },
  primitives: [
    {
      type: "graph-nodes",
      id: "loop",
      nodes: ids.map((id, i) => ({ id, label: STAGES[i], stage: i })),
      edges: ids.map((id, i) => ({
        from: id,
        to: ids[(i + 1) % ids.length],
        directed: true,
        stage: i,
      })),
      ...(step ? { step } : {}),
    },
  ],
});

describe("graph-nodes ring", () => {
  it("lays a long cycle out on a ring instead of falling back to a table", async () => {
    await loadAllRenderers();
    const out = renderScene(cycleSpec(), { width: 640, height: 400 });
    expect(out.degradation).toEqual({ rung: "none", reasons: [], replaced: [] });
    const svg = toSvgString(out.tree);
    for (const label of STAGES) expect(svg).toContain(label);
    expect(svg).not.toContain("<table");
  });

  it("runs a flow token along the edge of the current stage, and none under reduced motion", async () => {
    await loadAllRenderers();
    const moving = toSvgString(renderScene(cycleSpec("$step"), { width: 640, height: 400 }).tree);
    expect(moving.match(/<animateMotion/g)?.length).toBe(1);
    const still = toSvgString(
      renderScene(cycleSpec("$step"), { width: 640, height: 400, reducedMotion: true }).tree,
    );
    expect(still).not.toContain("animateMotion");
  });
});
