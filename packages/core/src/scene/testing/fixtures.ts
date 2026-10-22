import { CATALOG_RULES, PRIMITIVES } from "../../../generated/primitives.js";
import type { SceneSpec } from "../../contracts.js";
import type { Catalog } from "../catalog.js";

export const catalog: Catalog = { rules: CATALOG_RULES.rules, primitives: PRIMITIVES };

/** A left-Riemann sum of x² with a rectangle-count slider, as a valid SceneSpec. */
export const riemannSpec: SceneSpec = {
  version: "1",
  model: {
    kind: "function",
    expr: "x^2",
    domain: [0, 2],
    params: { n: { range: [1, 64], step: 1, init: 1 } },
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
  interaction: [{ kind: "slider", sets: "n", label: "rectangles" }],
  bindings: [{ param: "n", to: ["riemann.n", "sum.value"] }],
};
