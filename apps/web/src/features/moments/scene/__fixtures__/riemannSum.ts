import type { SceneSpec } from "../../../session/contracts";

/** Left Riemann sum of x^2 on [0, 1] with a slider for the number of rectangles. */
export const RIEMANN_SUM_SPEC: SceneSpec = {
  version: "1",
  model: {
    kind: "function",
    expr: "x^2",
    domain: [0, 1],
    checks: [{ at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 }],
  },
  primitives: [
    { id: "ax", type: "axes", x: { range: [0, 1] }, y: { range: [0, 1.2] } },
    { id: "f", type: "curve", of: "model", on: "ax" },
    {
      id: "r",
      type: "area",
      interval: [0, 1],
      method: "left",
      n: "$n",
      on: "ax",
      tone: "accent",
      under: "f",
    },
    { id: "sum", type: "label-readout", corner: "top-right", label: "suma", value: "r.value" },
  ],
  control: { type: "slider", param: "n", range: [1, 64], step: 1, label: "rectangles" },
  bindings: [{ param: "n", to: ["r.n", "sum.value"] }],
};
