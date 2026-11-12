// The representations an assistant chooses by what must be understood. Each names the primitives it
// suggests; the cheat-sheet describes them from @aporia/core meta, so nothing about a primitive is written by hand here.
import type { PrimitiveType } from "@aporia/core/generated";
import type { Layer } from "../scenes/registry.js";

export interface Representation {
  readonly id: string;
  readonly title: string;
  readonly layer: Layer;
  /** What must be understood, in one line. */
  readonly when: string;
  readonly rules: readonly string[];
  readonly primitives: readonly PrimitiveType[];
}

/** Rules that hold for every representation. */
export const GENERAL_RULES: readonly string[] = [
  "Show the mechanism: objects, their relationships, and a visible change. A table of arithmetic alone does not explain a transformation.",
  "Use consistent colors for mathematical roles, direct labels, clear hierarchy and deliberate whitespace, as in 3Blue1Brown visual explanations. Dark backgrounds alone do not provide this quality.",
  "Independent views occupy separate layout.regions (arrange row or column). Primitives otherwise share the entire canvas; coordinates do not create panels.",
  "A region's weight sets its share and a group nests regions the other way; without weights, text and tables take the height they need and plots share the rest, and a narrow row stacks on a phone.",
  "Inspect aporia_preview before showing a draft: initial/revealed states, narrow width and representative control values. Validation is not visual review.",
  "Choose by expressive fit: layers describe capabilities, not quality ranks or a requirement to exhaust canned scenes first.",
  "The real object before a metaphor.",
  "Expose only meaningful controls and readings; zero controls is valid and linked phenomena may need several inputs. Keep controls below the drawing.",
  "For an agreed prediction, record the person's words before revealing; a requested explanation needs no prediction gate.",
  "Provenance on every datum.",
];

export const REPRESENTATIONS: readonly Representation[] = [
  {
    id: "graph",
    title: "Coordinate plot",
    layer: 1,
    when: "A quantity that changes with another.",
    rules: [
      "The axis and its units come from the problem.",
      "Name each curve with its label when the plot has more than one. A straight line between two points is a segment; its label may carry {slope} or {length}.",
    ],
    primitives: [
      "axes",
      "curve",
      "segment",
      "area",
      "point",
      "bar",
      "scatter",
      "label-readout",
      "prediction-overlay",
      "highlight",
      "callouts",
    ],
  },
  {
    id: "geometry",
    title: "Geometry",
    layer: 1,
    when: "Shapes, coordinates, mathematical arrays and geometric measures.",
    rules: [
      "Draw the shape with its real measures.",
      "A grid takes rows and cols from params, tints cells with cellFill even without axes, names its axes with xTitle and yTitle, and counts rows upward with origin: bottom.",
    ],
    primitives: [
      "grid",
      "shape",
      "segment",
      "vector",
      "point",
      "axes",
      "number-line",
      "label-readout",
      "callouts",
    ],
  },
  {
    id: "simulation",
    title: "Simulation",
    layer: 1,
    when: "A process that unfolds over time; with `play` it visibly advances.",
    rules: [
      "Play must evolve the modeled state, not just move a highlight. Expose the inputs needed to investigate that state.",
      "Use a sandbox when the native primitives cannot express the actual dynamics.",
    ],
    primitives: [
      "axes",
      "curve",
      "point",
      "vector",
      "particle-flow",
      "state-machine",
      "label-readout",
    ],
  },
  {
    id: "structure",
    title: "Relationship diagram",
    layer: 1,
    when: "Relations, causes, arguments or dependencies.",
    rules: [
      "Nodes carry their text; edges carry their direction.",
      "A missing edge is a question, not a datum.",
      "A node may carry a sub line and a tone; edges and transitions may be dashed (missing or proposed) and toned; give x and y to keep an authored arrangement.",
    ],
    primitives: ["graph-nodes", "tree", "argument-map", "label-readout", "callouts", "highlight"],
  },
  {
    id: "annotated_source",
    title: "Annotated text",
    layer: 1,
    when: "A text, a quotation or a ticket that must be read closely.",
    rules: [
      "Quotations are literal; never rewrite them.",
      "Callouts point at a specific fragment.",
      "A span's role shows as a tag beside its line unless a callout names it; give a span a tone (accent, tension, muted) when its colour carries meaning, or set roleTags: false.",
    ],
    primitives: ["annotated-text", "text-frame", "callouts", "highlight"],
  },
  {
    id: "program",
    title: "Code and program state",
    layer: 1,
    when: "A program's execution, analysis or transformation that must be followed.",
    rules: [
      "Show the relevant source with concrete inputs, state and output when execution is the question. Distinguish a real run from a generated trace or illustrative transformed IR.",
      "Code is for inspecting a program, not a container for narrative, tables of costs or a diagram written in prose. When the question changes to quantities or connections, change or link the representation rather than keeping code by inertia.",
      "For an analysis, link source objects to the input facts, deduction and changed facts. For a transformation, link corresponding source and result objects. A listing beside a completed classification table shows the answer, not how it was obtained; read composition for linked views.",
    ],
    primitives: ["code", "graph-nodes", "illustration", "callouts", "highlight", "label-readout"],
  },
  {
    id: "table",
    title: "Table",
    layer: 1,
    when: "A dataset or alternatives whose rows and columns are the actual object of comparison.",
    rules: [
      "Use this for data comparison, not as the default for a mathematical matrix or a list of worked calculations. Preserve the geometry of mathematical objects with grid, illustration or a custom composition.",
      "Distinguish computed results from assumed inputs; provenance does not make a redundant table explanatory.",
      "Bars only when comparing magnitudes.",
      "Counts or frequencies: one bar per category, values: true, largest first; a callout names a row as '<bar>.<category>'.",
    ],
    primitives: ["table", "bar", "matrix-heat", "label-readout", "highlight"],
  },
  {
    id: "space",
    title: "3D",
    layer: 1,
    when: "An object in space: a molecule, a part, a structure.",
    rules: [
      "One view by default; choose a camera exposing the mechanism and check narrow screens.",
      "Plan silhouette, purposeful parts, contacts/pivots, material hierarchy and occlusion before writing geometry. A few boxes are a schematic, not detailed anatomy.",
      "Use groups and shared coordinates for connected moving parts; all geometry/readouts follow the same parameters.",
      "For progressive framing, read aporia_guide motion: presentation.states can frame transformed object bounds without creating teaching controls.",
      "Enable pick and name selectable parts. Orbit is inspection, not a mechanism; add a meaningful model control when the explanation needs change.",
      "Inspect the real WebGL widget, its controls and alternate camera angles. aporia_preview cannot capture external engines.",
    ],
    primitives: ["space3d", "label-readout", "callouts"],
  },
  {
    id: "device",
    title: "Authored SVG and assembled objects",
    layer: 2,
    when: "A custom 2D composition of mathematical objects, diagrams, source material or articulated physical parts.",
    rules: [
      "Use illustration for authored SVG shapes, brackets, mathematical marks and linked arrangements; it is not limited to anatomy or machines. Read primitive.illustration for all nested fields and transforms.",
      "Name the parts the way the field names them.",
      "Connected parts must move together where the mechanism requires it; emphasize only the part relevant to the current question.",
      "Assembly: showGhost toggles ghost pieces, visible hides a piece, keepPivot keeps a written pivot exact, tautTone colours a taut band. Illustration: pattern: hatch marks a cut; text in paper reads white on a dark fill.",
    ],
    primitives: ["illustration", "assembly", "parts-map", "callouts", "label-readout"],
  },
  {
    id: "timeline",
    title: "Timeline",
    layer: 1,
    when: "Facts or steps that matter by their order.",
    rules: [
      "The order is the content.",
      "Every event carries its source or provenance.",
      "Events with a lane draw in named rows; end makes a span; state (done, pending, missed) styles the mark.",
    ],
    primitives: ["timeline", "callouts", "highlight", "label-readout"],
  },
  {
    id: "sandbox",
    title: "Sandbox",
    layer: 3,
    when: "A responsive custom composition, linked SVG/canvas/3D views, direct manipulation or a simulation needing a program.",
    rules: [
      "For cinematic 2D/3D handoffs, read aporia_guide motion for ctx.presentation, ctx.motion, persistence and cleanup. Author explicit correspondences and absolute final states.",
      "Use native primitives when they express the mechanism faithfully. Use a sandbox for a custom linked composition, crafted geometry or behavior that those primitives cannot express; inspect the real browser output.",
    ],
    primitives: ["sandbox"],
  },
];

const BY_ID: ReadonlyMap<string, Representation> = new Map(
  REPRESENTATIONS.map((rep) => [rep.id, rep]),
);

/** The representation with this id, if any. */
export const representationOf = (id: string): Representation | undefined => BY_ID.get(id);
