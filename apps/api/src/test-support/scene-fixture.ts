import type { Moment } from "@aporia/core/generated";

/** A valid scene (the Riemann example of contracts/schemas/moment.schema.yaml) for moments that a test reads back. */
export const RIEMANN_SPEC: Moment["spec"] = {
  version: "1",
  model: {
    kind: "function",
    expr: "x^2",
    domain: [0, 2],
    checks: [
      { at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 },
      { invariant: "riemann_left(n) <= integral", tol: 1e-9 },
    ],
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [0, 2], label: "x" },
      y: { range: [0, 4], label: "f(x)" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "area", id: "riemann", under: "f", method: "left", n: "$n", on: "ax", tone: "accent" },
    { type: "label-readout", id: "sum", value: "riemann_left($n)", unit: "", corner: "top-right" },
  ],
  control: { type: "slider", param: "n", range: [1, 64], step: 1, label: "rectangles" },
  bindings: [{ param: "n", to: ["riemann.n", "sum.value"] }],
};
