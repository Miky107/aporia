/** Inline v2 scenes (no templates): text structure, and a simulation viewed in two linked frames. */

export const CITATIONS = [
  {
    id: "c1",
    sourceDocumentId: "doc:kant",
    spanId: "sp:2",
    quote:
      "Nothing can possibly be conceived in the world which could be called good without qualification, except a good will.",
  },
  {
    id: "c2",
    sourceDocumentId: "doc:guia",
    spanId: "sp:12",
    page: 12,
    quote: "Power, riches, honor, health itself.",
  },
];

export const CLAIMS = [
  {
    id: "k1",
    text: "Only a good will is good",
    kind: "quote",
    grounding: { mode: "cited", citations: ["c1"] },
  },
  {
    id: "k2",
    text: "Gifts breed arrogance",
    kind: "quote",
    grounding: { mode: "cited", citations: ["c2"] },
  },
];

/** Argument map over `model.data` with cited claims; no axes, no params. */
export function argumentScene(): unknown {
  return {
    version: "2",
    model: {
      kind: "graph",
      data: {
        nodes: [
          { id: "C", role: "claim", claim: "k1" },
          { id: "G1", role: "ground", text: "Talents can be harmful" },
          { id: "W", role: "warrant", text: "Whatever is good without qualification always is" },
          { id: "R", role: "rebuttal", text: "There are exceptions" },
        ],
        links: [
          { from: "G1", to: "W", kind: "causes", strength: 0.8 },
          { from: "W", to: "C", polarity: "-", strength: 0.4 },
        ],
      },
      checks: [{ structure: "acyclic" }],
    },
    claims: CLAIMS,
    citations: CITATIONS,
    primitives: [
      {
        type: "argument-map",
        id: "am",
        claim: { id: "C", text: "Only a good will is good" },
        grounds: [{ id: "G1", text: "Talents can be harmful" }],
        warrants: [
          { id: "W", text: "Whatever is good without qualification always is", links: ["G1"] },
        ],
        rebuttals: [{ id: "R", text: "There are exceptions", against: "C" }],
      },
    ],
  };
}

/** Timeline + text-frame + annotated-text; no axes. */
export function textScene(): unknown {
  return {
    version: "2",
    model: {
      kind: "timeline",
      data: {
        events: [
          { id: "e1", at: "1789-05-05", label: "Estates General" },
          { id: "e2", at: "1789-07-14", label: "Storming of the Bastille" },
        ],
      },
      checks: [{ structure: "acyclic" }],
    },
    primitives: [
      {
        type: "timeline",
        id: "tl",
        events: [
          { id: "e1", at: "1789-05-05", label: "Estates General" },
          { id: "e2", at: "1789-07-14", label: "Storming of the Bastille" },
        ],
        selected: "e2",
      },
      { type: "text-frame", id: "tf", text: "El gato duerme sobre la alfombra roja", lang: "es" },
      {
        type: "annotated-text",
        id: "at",
        on: "tf",
        spans: [
          { id: "s1", start: 0, end: 7, role: "subject" },
          { id: "s2", start: 8, end: 14, role: "verb" },
        ],
      },
    ],
  };
}

/**
 * A spring simulated with RK4, read through `sim.x` at the slider time `t`, drawn in two linked frames
 * (the function and a second view of it) with a derived value and a `revealAfter` prediction gate.
 */
export function springScene(): unknown {
  return {
    version: "2",
    model: {
      kind: "simulation",
      expr: "cos(sqrt($k) * x)",
      domain: [0, 6],
      params: { k: { range: [0.5, 4], init: 1, step: 0.5 } },
      derived: { omega: "sqrt($k)", period: "2 * 3.14159265 / omega" },
      simulation: {
        state: { x: 1, v: 0 },
        step: { x: "v", v: "-$k * x" },
        integrator: "rk4",
        dt: 0.05,
        horizon: 6,
        observe: ["x", "v"],
      },
      checks: [{ at: { x: 0, k: 1 }, expect: { y: 1 }, tol: 1e-9 }],
    },
    layout: {
      regions: [
        { id: "left", primitives: ["a1", "f"] },
        { id: "right", primitives: ["a2", "g", "pos", "per"] },
      ],
      arrange: "row",
      constraints: [],
    },
    interaction: [
      { id: "t-slider", kind: "slider", sets: "t", label: "time t", range: [0, 6], step: 0.1 },
    ],
    primitives: [
      {
        type: "axes",
        id: "a1",
        x: { range: [0, 6], label: "t" },
        y: { range: [-1.2, 1.2], label: "x" },
      },
      { type: "curve", id: "f", of: "model", on: "a1" },
      {
        type: "axes",
        id: "a2",
        x: { range: [0, 6], label: "t" },
        y: { range: [-1.2, 1.2], label: "x" },
      },
      { type: "curve", id: "g", of: "model", on: "a2" },
      { type: "label-readout", id: "pos", value: "sim.x", label: "x(t)", corner: "top-right" },
      {
        type: "label-readout",
        id: "per",
        value: "model.period",
        label: "periodo",
        corner: "top-left",
        revealAfter: "prediction",
      },
    ],
    bindings: [],
  };
}
