// A small verified scene used by the scene tests: a Riemann sum with a question and a probe.
export const SLIDER_SUM = {
  version: "2",
  model: {
    kind: "function",
    expr: "sqrt(x)",
    domain: [0, 4],
    params: { n: { init: 2, range: [1, 32], step: 1 } },
    derived: { sum: "riemann_left($n)" },
    checks: [{ at: { x: 4 }, expect: { y: 2 } }],
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [0, 4], label: "x" },
      y: { range: [0, 2.2], label: "f(x)" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "area", id: "riemann", under: "f", method: "left", n: "$n", on: "ax", tone: "accent" },
    {
      type: "label-readout",
      id: "sum",
      value: "$sum",
      label: "left sum",
      corner: "top-right",
      revealAfter: "prediction",
    },
  ],
  interaction: [
    {
      kind: "slider",
      id: "i-n",
      label: "Number of rectangles",
      sets: "n",
      range: [1, 32],
      step: 1,
    },
  ],
  bindings: [{ param: "n", to: ["riemann.n"] }],
  question: {
    text: "If you double the number of rectangles, what happens to the sum?",
    expects: { kind: "direction" },
    probe: { readout: "sum", param: "n", from: 2, to: 4 },
  },
};
