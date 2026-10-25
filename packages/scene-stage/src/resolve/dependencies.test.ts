import { expect, it, vi } from "vitest";
import { compileStage } from "../compile.js";
import { resolveStage } from "./index.js";
import type { StageContext } from "../types.js";
const context: StageContext = {
  width: 600,
  height: 360,
  locale: "en",
  params: { slope: 2, move: 0, speed: 1, count: 1234.5 },
  theme: {
    ink: "#111111",
    accent: "#3388bb",
    muted: "#888888",
    tension: "#cc7755",
    background: "#ffffff",
  },
};
it("does not resample a curve or point geometry for unrelated quantities and visual poses", () => {
  const compiled = compileStage({
      nodes: [
        { id: "curve", kind: "plot", expr: "$slope*x", resolution: 1000 },
        { id: "point", kind: "circle", x: "$move", radius: 10 },
        {
          id: "polygon",
          kind: "polygon",
          points: [
            [0, 0],
            ["$slope", 1],
            [2, 0],
          ],
        },
      ],
    }),
    evaluate = vi.fn(compiled.evaluate),
    stage = { ...compiled, evaluate },
    before = resolveStage(stage, context);
  evaluate.mockClear();
  const next = resolveStage(stage, {
    ...context,
    params: { ...context.params, move: 3, unrelated: 10 },
    pose: { curve: { opacity: 0.4 } },
  });
  expect(at(next, 0).paths).toBe(at(before, 0).paths);
  expect(at(next, 1).paths).toBe(at(before, 1).paths);
  expect(at(next, 2).paths).toBe(at(before, 2).paths);
  expect(evaluate.mock.calls.filter(([source]) => source === "$slope*x")).toHaveLength(0);
  expect(at(next, 1).transform[4]).toBe(3);
  const changed = resolveStage(stage, { ...context, params: { ...context.params, slope: 4 } });
  expect(at(changed, 0).paths).not.toBe(at(before, 0).paths);
  expect(at(changed, 2).paths).not.toBe(at(before, 2).paths);
  expect(at(changed, 1).paths).toBe(at(before, 1).paths);
});
it("distinguishes sampled curve coordinates from actual clock and model dependencies", () => {
  const stage = compileStage({
      nodes: [
        { id: "curve", kind: "plot", map: ["t", "t^2"] },
        { id: "deformed", kind: "circle", radius: 1, deformation: ["x", "y+t*speed"] },
        { id: "trace", kind: "trace", expr: "x^2", domain: [0, 10] },
        { id: "parameter", kind: "plot", expr: "$t*x" },
      ],
    }),
    initial = { ...context, time: 1, params: { ...context.params, t: 2 } },
    a = resolveStage(stage, initial),
    b = resolveStage(stage, { ...initial, time: 2 });
  expect(at(b, 0).paths).toBe(at(a, 0).paths);
  expect(at(b, 1).paths).not.toBe(at(a, 1).paths);
  expect(at(b, 2).paths).not.toBe(at(a, 2).paths);
  expect(at(b, 3).paths).toBe(at(a, 3).paths);
  const c = resolveStage(stage, { ...initial, time: 2, params: { ...initial.params, t: 3 } });
  expect(at(c, 0).paths).toBe(at(b, 0).paths);
  expect(at(c, 1).paths).toBe(at(b, 1).paths);
  expect(at(c, 3).paths).not.toBe(at(b, 3).paths);
});
it("retains viewport and localization inputs while separating them from model names", () => {
  const stage = compileStage({
      nodes: [
        {
          id: "point",
          kind: "circle",
          x: "viewportWidth / 2 + $viewportWidth",
          y: "viewportHeight / 2",
        },
        { id: "label", kind: "text", text: "{count}", fontSize: 18 },
      ],
    }),
    input = { ...context, params: { ...context.params, viewportWidth: 2 } },
    a = resolveStage(stage, input),
    b = resolveStage(stage, { ...input, width: 400, height: 200, locale: "de" });
  expect(at(a, 0).transform[4]).toBe(302);
  expect(at(b, 0).transform[4]).toBe(202);
  expect(at(b, 0).transform[5]).toBe(100);
  expect(at(b, 1).props["text"]).toBe("1.234,5");
  const c = resolveStage(stage, {
    ...input,
    params: { ...input.params, viewportWidth: 5, count: 2 },
  });
  expect(at(c, 0).transform[4]).toBe(305);
  expect(at(c, 1).props["text"]).toBe("2");
});
it("rejects malformed geometry expressions while allowing real discontinuities", () => {
  const bad = compileStage({ nodes: [{ id: "curve", kind: "plot", expr: "x.." }] });
  expect(() => resolveStage(bad, context)).toThrow("stage expression");
  const valid = compileStage({
    nodes: [{ id: "curve", kind: "plot", expr: "1/x", domain: [-1, 1] }],
  });
  expect(resolveStage(valid, context)[0]?.paths.length).toBeGreaterThan(1);
});
it("recomputes only affected bindings and distinguishes local shadowing from explicit params", () => {
  const compiled = compileStage({
      nodes: [
        { id: "source", kind: "tracker", value: ["$move", "$slope"] },
        { id: "result", kind: "circle" },
        { id: "dependent", kind: "circle" },
      ],
      bindings: [
        {
          target: "result",
          property: "x",
          expr: "slope + $slope",
          sources: { slope: { node: "source", property: "value", index: 0 } },
        },
        {
          target: "dependent",
          property: "x",
          expr: "p*2",
          sources: { p: { node: "result", property: "x" } },
        },
      ],
    }),
    evaluate = vi.fn(compiled.evaluate),
    stage = { ...compiled, evaluate };
  const a = resolveStage(stage, context);
  expect(at(a, 2).transform[4]).toBe(4);
  evaluate.mockClear();
  resolveStage(stage, { ...context, params: { ...context.params, unrelated: 10 } });
  expect(evaluate.mock.calls).toHaveLength(0);
  const b = resolveStage(stage, { ...context, params: { ...context.params, move: 3 } });
  expect(at(b, 1).transform[4]).toBe(5);
  expect(at(b, 2).transform[4]).toBe(10);
  const c = resolveStage(stage, { ...context, params: { ...context.params, move: 3, slope: 4 } });
  expect(at(c, 1).transform[4]).toBe(7);
  expect(at(c, 2).transform[4]).toBe(14);
});
it("invalidates shadowed constants and local fallbacks of parameter references", () => {
  const stage = compileStage({
      nodes: [
        { id: "point", kind: "circle", x: "pi", y: "$viewportWidth" },
        { id: "deformed", kind: "circle", radius: 1, deformation: ["x", "y+$t"] },
      ],
    }),
    a = resolveStage(stage, { ...context, time: 1, params: { pi: 2 } }),
    b = resolveStage(stage, { ...context, width: 400, time: 2, params: { pi: 4 } });
  expect(at(a, 0).transform[4]).toBe(2);
  expect(at(b, 0).transform[4]).toBe(4);
  expect(at(a, 0).transform[5]).toBe(600);
  expect(at(b, 0).transform[5]).toBe(400);
  expect(at(b, 1).paths).not.toBe(at(a, 1).paths);
  expect(at(b, 1).paths[0]?.points[0]?.y).toBe(2);
  const c = resolveStage(stage, { ...context, time: 3, params: { pi: 4, t: 10 } }),
    d = resolveStage(stage, { ...context, time: 4, params: { pi: 4, t: 10 } });
  expect(at(d, 1).paths).toBe(at(c, 1).paths);
});

function at(nodes: ReturnType<typeof resolveStage>, index: number) {
  const node = nodes[index];
  if (!node) throw new Error("missing resolved node");
  return node;
}
