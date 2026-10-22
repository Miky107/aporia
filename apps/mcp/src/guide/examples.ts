// The complete example the guide shows for each representation (aporia_guide topic scenes.<representation>), and the one
// minimal spec of the scenes overview. Each is a SceneSpec as the person's assistant would write it, with the optional
// boilerplate left out; examples.test.ts runs every one through the gate aporia_show uses, so the guide never shows an
// invalid spec.
import { PLOT_EXAMPLES } from "./examples-plots.js";
import { TEXT_EXAMPLES } from "./examples-text.js";

export interface GuideExample {
  readonly representation: string;
  readonly topic: string;
  readonly spec: Readonly<Record<string, unknown>>;
}

export const GUIDE_EXAMPLES: readonly GuideExample[] = [...PLOT_EXAMPLES, ...TEXT_EXAMPLES];

/** The smallest figure that shows: two nodes and an edge, no version, no model. */
export const MINIMAL_SPEC: Readonly<Record<string, unknown>> = {
  primitives: [
    {
      type: "graph-nodes",
      id: "g",
      layout: "layered",
      nodes: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
      edges: [{ from: "a", to: "b" }],
    },
  ],
};

/** The examples of one representation, in the order the guide shows them. */
export const examplesOf = (representation: string): GuideExample[] =>
  GUIDE_EXAMPLES.filter((example) => example.representation === representation);
