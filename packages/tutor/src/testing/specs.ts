import type { SceneSpec } from "@aporia/core/generated";

/** Left-Riemann sum of x^2 with a rectangle slider and a direction question that code answers via the probe. */
export const functionSpec = (): SceneSpec => ({
  version: "1",
  model: { kind: "function", expr: "x^2", domain: [0, 2], checks: [{ at: { x: 1 }, expect: { y: 1 }, tol: 1e-9 }] },
  primitives: [
    { type: "axes", id: "ax", x: { range: [0, 2], label: "x" }, y: { range: [0, 4], label: "f(x)" } },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "area", id: "riemann", under: "f", method: "left", n: "$n", on: "ax", tone: "accent" },
    { type: "label-readout", id: "sum", value: "riemann_left($n)", unit: "", corner: "top-right" },
  ],
  control: { type: "slider", param: "n", range: [1, 64], step: 1, label: "rectangles" },
  bindings: [{ param: "n", to: ["riemann.n", "sum.value"] }],
  question: {
    text: "If you increase the number of rectangles, does the sum go up, go down, or stay the same?",
    expects: { kind: "direction" },
    probe: { param: "n", readout: "sum", from: 1, to: 64 },
  },
});

/** The same figure with a primitive the catalog does not know: the verifier rejects it, `degradeSpec` can drop it. */
export const brokenFunctionSpec = (): SceneSpec => ({
  ...functionSpec(),
  primitives: [...functionSpec().primitives, { type: "hologram", id: "h" }],
});

/** A history figure composed freely: events in a timeline, an ordering question answered from the model data. */
export const timelineSpec = (): SceneSpec => ({
  version: "1",
  model: {
    kind: "timeline",
    checks: [{ structure: "ordered" }],
    data: {
      events: [
        { id: "e1", label: "Estates General", at: "1789-05", order: 1 },
        { id: "e2", label: "Storming of the Bastille", at: "1789-07", order: 2 },
      ],
    },
  },
  primitives: [
    {
      type: "timeline",
      id: "tl",
      events: [
        { id: "e1", at: "1", label: "Estates General" },
        { id: "e2", at: "2", label: "Storming of the Bastille" },
      ],
    },
  ],
  interaction: [{ kind: "order", label: "Order the events", items: ["e1", "e2"] }],
  question: { text: "What happened first?", expects: { kind: "order" }, probe: { order: "events" } },
});

/** A grammar figure: a table of verb forms the learner completes. */
export const grammarSpec = (): SceneSpec => ({
  version: "1",
  model: { kind: "dataset", data: { rows: [{ person: "I", form: "speak" }, { person: "you", form: "speak" }] }, checks: [{ invariant: "2 > 1" }] },
  primitives: [{ type: "table", id: "tb", columns: [{ key: "person", label: "person" }, { key: "form", label: "form" }], rows: [{ person: "I", form: "speak" }, { person: "you", form: "speak" }] }],
  question: { text: "How is \"to speak\" conjugated with \"she\"?", expects: { kind: "form" }, probe: { lookup: "form" } },
});
