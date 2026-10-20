import type { SceneSpec } from "../../../session/contracts";

/** A function curve with one slider bound to the readout. */
export const FUNCTION_CURVE_SPEC: SceneSpec = {
  version: "1",
  model: {
    kind: "function",
    expr: "sin(x)",
    domain: [0, 6.28],
    checks: [{ at: { x: 0 }, expect: { y: 0 }, tol: 1e-9 }],
  },
  primitives: [
    {
      id: "ax",
      type: "axes",
      x: { label: "x", range: [0, 6.28] },
      y: { label: "sen(x)", range: [-1.2, 1.2] },
    },
    { id: "f", type: "curve", of: "model", on: "ax" },
    { id: "fx", type: "label-readout", corner: "top-right", label: "f(x₀)", value: "f($x0)" },
  ],
  control: { type: "slider", param: "x0", range: [0, 6.28], step: 0.1, label: "x₀" },
  bindings: [{ param: "x0", to: ["fx.value"] }],
};
