import type { SceneSpec } from "@aporia/core";

type Pair = readonly [number, number];

/** Left-Riemann sum of `expr` over `domain` with a rectangle-count slider (inline, template-free). */
export function riemannSpec(expr = "x^2", domain: Pair = [0, 1], yMax = 1.2): SceneSpec {
  return {
    version: "1",
    model: {
      kind: "function",
      expr,
      domain: [...domain],
      params: { n: { range: [1, 64], step: 1, init: 1 } },
      checks: [{ at: { x: domain[1] }, expect: { y: 1 }, tol: 1e9 }],
    },
    primitives: [
      { type: "axes", id: "ax", x: { range: [...domain] }, y: { range: [0, yMax] } },
      { type: "curve", id: "f", of: "model", on: "ax" },
      {
        type: "area",
        id: "r",
        under: "f",
        method: "left",
        n: "$n",
        interval: [...domain],
        on: "ax",
        tone: "accent",
      },
      { type: "label-readout", id: "sum", value: "r.value", label: "sum", corner: "top-right" },
    ],
    interaction: [{ id: "control", kind: "slider", sets: "n", label: "rectangles" }],
    bindings: [{ param: "n", to: ["r.n", "sum.value"] }],
  };
}

/** `sin(x)` with a readout of f(x0) driven by the slider. */
export function sineSpec(): SceneSpec {
  return {
    version: "1",
    model: {
      kind: "function",
      expr: "sin(x)",
      domain: [0, 6.28],
      params: { x0: { range: [0, 6.28], step: 0.1, init: 0 } },
      checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
    },
    primitives: [
      {
        type: "axes",
        id: "ax",
        x: { range: [0, 6.28], label: "x" },
        y: { range: [-1.2, 1.2], label: "sin(x)" },
      },
      { type: "curve", id: "f", of: "model", on: "ax" },
      { type: "label-readout", id: "fx", value: "f($x0)", label: "f(x₀)", corner: "top-right" },
    ],
    interaction: [{ id: "control", kind: "slider", sets: "x0", label: "x₀" }],
    bindings: [{ param: "x0", to: ["fx.value"] }],
  };
}

/** A spec with extra primitives appended; handy for per-primitive tests. */
export function withPrimitives(spec: SceneSpec, ...extra: Record<string, unknown>[]): SceneSpec {
  return { ...spec, primitives: [...spec.primitives, ...extra] as SceneSpec["primitives"] };
}
