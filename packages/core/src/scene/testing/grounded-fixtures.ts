import type { SceneSpec } from "../../contracts.js";
import type { SourceSpan } from "../violation.js";

/** Material the timeline figure cites; the engine hands these to `validateScene`. */
export const SOURCES: readonly SourceSpan[] = [
  {
    sourceDocumentId: "doc-1",
    spanId: "p1-s1",
    text: "First the café opened in 1618; years later the treaty was signed in 1648.",
  },
];
export const FACTS: readonly { readonly id: string }[] = [{ id: "f-liga" }];

/** A version 2 figure composed freely: grounded events, an order interaction, an order probe. */
export const timelineSpec: SceneSpec = {
  version: "2",
  citations: [
    { id: "c1", sourceDocumentId: "doc-1", spanId: "p1-s1", quote: "the café opened in 1618" },
  ],
  claims: [
    {
      id: "k1",
      text: "The café opened in 1618",
      kind: "date",
      targets: ["event:e1"],
      grounding: { mode: "cited", citations: ["c1"] },
    },
    {
      id: "k2",
      text: "The treaty was signed in 1648",
      kind: "date",
      targets: ["event:e2"],
      grounding: { mode: "curated", factRef: "f-liga" },
    },
  ],
  model: {
    kind: "timeline",
    checks: [{ structure: "ordered" }],
    data: {
      events: [
        { id: "e1", label: "The café opens", at: "1618", order: 1 },
        { id: "e2", label: "The treaty is signed", at: "1648", order: 2 },
      ],
    },
  },
  primitives: [
    {
      type: "timeline",
      id: "tl",
      events: [
        { id: "e1", at: "1", label: "Café" },
        { id: "e2", at: "2", label: "Treaty" },
      ],
    },
  ],
  interaction: [{ kind: "order", label: "Order the facts", items: ["e1", "e2"] }],
  question: {
    text: "What happened first?",
    expects: { kind: "order" },
    probe: { order: "events" },
  },
};

type Claim = NonNullable<SceneSpec["claims"]>[number];
const claim = (id: string, over: Partial<Claim>): Claim => ({
  id,
  text: "statement",
  kind: "causal",
  targets: ["tl"],
  grounding: { mode: "general" },
  ...over,
});

const withModel = (over: Partial<SceneSpec["model"]>): SceneSpec => ({
  ...timelineSpec,
  model: { ...timelineSpec.model, ...over },
});

/** One failing spec per version 2 rule id. */
export const FAILING_V2: Readonly<Record<string, SceneSpec>> = {
  "ungrounded-claim": { ...timelineSpec, claims: [] },
  "claim-grounding-complete": {
    ...timelineSpec,
    claims: [claim("k1", { kind: "date", targets: ["event:e1"] })],
  },
  "claim-targets-exist": { ...timelineSpec, claims: [claim("k1", { targets: ["event:ghost"] })] },
  "citation-quote-in-span": {
    ...timelineSpec,
    citations: [
      {
        id: "c1",
        sourceDocumentId: "doc-1",
        spanId: "p1-s1",
        quote: "does not appear in the text",
      },
    ],
  },
  "general-budget": {
    ...timelineSpec,
    claims: [...(timelineSpec.claims ?? []), ...["k3", "k4", "k5"].map((id) => claim(id, {}))],
  },
  "probe-not-interpretive": {
    ...timelineSpec,
    claims: [
      ...(timelineSpec.claims ?? []),
      claim("k3", {
        kind: "interpretation",
        targets: ["event:e1"],
        grounding: { mode: "inferred" },
      }),
    ],
  },
  "strict-primitive-props": {
    ...timelineSpec,
    primitives: [{ type: "timeline", id: "tl", bogus: 1 }],
  },
  "simulation-bounded": withModel({
    kind: "simulation",
    simulation: {
      state: { y: 1 },
      step: { y: "-y" },
      dt: 0.001,
      horizon: 100,
      integrator: "rk4",
      observe: ["z"],
    },
  }),
  "simulation-step-complete": withModel({
    kind: "simulation",
    simulation: {
      state: { y: 1, w: 0 },
      step: { y: "-(", z: "1" },
      dt: 0.1,
      horizon: 10,
      integrator: "euler",
    },
  }),
  "interaction-id-unique": {
    ...timelineSpec,
    interaction: [
      { kind: "order", label: "a", id: "same" },
      { kind: "order", label: "b", id: "same" },
    ],
  },
  "interaction-resolves-to-param": {
    ...timelineSpec,
    interaction: [{ kind: "slider", label: "k", sets: "ghost" }],
  },
  "layout-regions-resolve": {
    ...timelineSpec,
    layout: { regions: [{ id: "a", primitives: ["ghost"] }] },
  },
  "max-controls": {
    ...timelineSpec,
    interaction: Array.from({ length: 3 }, () => ({ kind: "order" as const, label: "o" })),
  },
};
