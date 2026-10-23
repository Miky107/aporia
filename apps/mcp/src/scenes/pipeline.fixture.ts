// Compatibility and layout fixture: a saved version-1 graph with a custom model,
// whole-graph callouts and an alternative with long notes anchored to individual nodes.
export const PIPELINE_SAVED: Readonly<Record<string, unknown>> = {
  version: "1",
  model: { kind: "custom", params: { step: { init: 0, range: [0, 5], step: 1 } }, checks: [] },
  primitives: [
    {
      type: "graph-nodes",
      id: "pipeline",
      layout: "layered",
      step: "$step",
      nodes: [
        { id: "input", label: "Source document", stage: 0 },
        { id: "parse", label: "Parse structure", stage: 1 },
        { id: "validate", label: "Validate fields", stage: 2 },
        { id: "normalize", label: "Normalize values", stage: 3 },
        { id: "index", label: "Build index", stage: 4 },
        { id: "output", label: "Search results", stage: 5 },
      ],
      edges: [
        { from: "input", to: "parse", label: "parse", stage: 1 },
        { from: "parse", to: "validate", label: "transform", stage: 2 },
        { from: "validate", to: "normalize", label: "transform", stage: 3 },
        { from: "normalize", to: "index", label: "transform", stage: 4 },
        { from: "index", to: "output", label: "return", stage: 5 },
      ],
    },
    {
      type: "callouts",
      id: "notes",
      items: [
        { n: 1, target: "pipeline", label: "parse", sub: "Read source text", reveal: true },
        {
          n: 2,
          target: "pipeline",
          label: "validate",
          sub: "Check required fields",
          reveal: true,
        },
        {
          n: 3,
          target: "pipeline",
          label: "normalize",
          sub: "Normalize parsed values",
          reveal: true,
        },
        {
          n: 4,
          target: "pipeline",
          label: "index",
          sub: "Create lookup entries",
          reveal: true,
        },
      ],
    },
  ],
  interaction: [{ kind: "stepper", label: "Stage", sets: "step" }],
  question: {
    text: "Which stage first checks whether required fields are present?",
    expects: { kind: "choice_free" },
  },
};

const NODE_NOTES = [
  [
    "pipeline.parse",
    "The parser turns the source document into a structured collection of fields.",
  ],
  [
    "pipeline.validate",
    "Validation checks required fields before the document moves to normalization.",
  ],
  [
    "pipeline.normalize",
    "Normalization converts equivalent values to a consistent representation.",
  ],
  [
    "pipeline.index",
    "Indexing connects normalized fields to entries that the search can retrieve.",
  ],
] as const;

/** The saved figure with each callout aimed at its node and a 60-90 character note under it. */
export const PIPELINE_AT_NODES: Readonly<Record<string, unknown>> = {
  ...PIPELINE_SAVED,
  primitives: [
    (PIPELINE_SAVED["primitives"] as unknown[])[0],
    {
      type: "callouts",
      id: "notes",
      items: NODE_NOTES.map(([target, sub], k) => ({
        n: k + 1,
        target,
        label: target.slice("pipeline.".length),
        sub,
        reveal: true,
      })),
    },
  ],
};
