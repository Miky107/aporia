// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { loadScene2d, paintScene2d } from "../engines/scene2d.js";
import { fitSession } from "./fit-session.js";
import { contentDiagram } from "../content.test-fixture.js";

const spec = {
  version: "1",
  model: {
    kind: "function",
    expr: "x",
    domain: [0, 1],
    checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
  },
  primitives: [
    {
      type: "graph-nodes",
      id: "g",
      nodes: Array.from({ length: 6 }, (_, i) => ({
        id: `n${String(i)}`,
        label: "A concrete dependency",
        sub: "A distinct intermediate result",
      })),
      edges: Array.from({ length: 5 }, (_, i) => ({
        from: `n${String(i)}`,
        to: `n${String(i + 1)}`,
      })),
    },
  ],
};

async function setup(height: number, given: unknown = spec) {
  await loadScene2d(given);
  const host = document.createElement("div");
  const scene = paintScene2d(host, given, {
    width: 390,
    height,
    localization: { locale: "en" },
    reducedMotion: true,
  });
  const session = {
    scene,
    resize: (width: number, next: number) => {
      scene.resize(width, next);
    },
  };
  const stage = { host, width: () => 390, setHeight: vi.fn<(height: number) => void>() };
  return { scene, session, stage };
}

it("tries available height before accepting a degraded narrow diagram", async () => {
  const { scene, session, stage } = await setup(220);
  expect(scene.instance.degradation.rung).not.toBe("none");
  expect(fitSession(session, stage, { height: 220, maxHeight: 620, spec })).toBe(620);
  expect(scene.instance.degradation.rung, JSON.stringify(scene.instance.degradation)).toBe("none");
  expect(stage.host.querySelector('[data-primitive="graph-nodes"]')).not.toBeNull();
  scene.dispose();
});

it("recovers a mixed source and diagram within the inline height budget", async () => {
  const { scene, session, stage } = await setup(359, contentDiagram);
  expect(scene.instance.degradation.rung).not.toBe("none");
  expect(fitSession(session, stage, { height: 359, maxHeight: 620, spec: contentDiagram })).toBe(
    620,
  );
  expect(scene.instance.degradation.rung, JSON.stringify(scene.instance.degradation)).toBe("none");
  expect(stage.host.querySelector('[data-primitive="graph-nodes"]')).not.toBeNull();
  expect(stage.host.querySelector('[data-primitive="code"]')).not.toBeNull();
  scene.dispose();
});

it("restores a readable layout if compacting it would trigger a table fallback", async () => {
  const { scene, session, stage } = await setup(620);
  expect(scene.instance.degradation.rung, JSON.stringify(scene.instance.degradation)).toBe("none");
  Object.defineProperty(scene.root, "getBBox", { value: () => ({ height: 100 }) });
  expect(fitSession(session, stage, { height: 620, maxHeight: 620, spec })).toBe(620);
  expect(scene.instance.degradation.rung, JSON.stringify(scene.instance.degradation)).toBe("none");
  expect(stage.setHeight.mock.calls.map(([height]) => height)).toEqual([200, 620]);
  scene.dispose();
});

it("keeps the original compact fallback if additional room cannot recover the diagram", async () => {
  const { scene, session, stage } = await setup(220);
  expect(fitSession(session, stage, { height: 220, maxHeight: 300, spec })).toBe(220);
  expect(scene.instance.degradation.rung).not.toBe("none");
  expect(stage.setHeight).not.toHaveBeenCalled();
  scene.dispose();
});
