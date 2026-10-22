// aporia_guide topic "scenes": the anatomy of a SceneSpec with one minimal example, the table of representations, and the
// library of ready figures. The model reads this before it composes anything, so it never has to guess the shape.
import { EXPRESSION_FUNCTIONS } from "@aporia/core/generated";
import type { LibraryScene } from "../scenes/library.js";
import { MINIMAL_SPEC } from "./examples.js";
import { GENERAL_RULES, REPRESENTATIONS } from "./representations.js";

const ANATOMY: readonly string[] = [
  "## Spec anatomy",
  "",
  "aporia_show takes spec, a JSON object. Only primitives is required:",
  "",
  '- version: optional; "2" when absent.',
  '- model: optional for a figure without math (a neutral model is filled in). For a curve: {kind: "function", expr: "<expression in x>", domain: [min, max]}.',
  "  - model.params: {name: {init, range: [min, max], step}}: what a control moves.",
  '  - model.derived: {name: "<expression>"}: values computed from the params.',
  "  - model.checks: optional, [] when absent; assertions that must hold, e.g. [{at: {x: 0}, expect: {y: 1}}].",
  '- primitives (required): [{type, id, ...props}], 1 to 12. ids are lowercase: a-z, 0-9, "-" and "_". A mark on axes says on: "<axes id>".',
  '- interaction: optional, at most 2 controls: [{kind: slider|stepper|toggle|select|play, label, sets: "<param>"}]; range and step come from the param.',
  "- question: optional, the prediction asked in chat: {text, expects: {kind: direction|value|order|shape|choice_free|span_ref|form|stance}, probe?}.",
  '  - probe {readout, param, from, to} lets the server compute the truth; that readout carries revealAfter: "prediction".',
  "",
  'Expressions: "$name" reads a param or a derived value (radius: "$r", value: "$area"); "<id>.<value>" reads a value a primitive computes ("sim.v" for a simulation state). Expressions use x, $params, pi, + - * / ^ and the functions ' +
    `${EXPRESSION_FUNCTIONS.filter((f) => f.signature === undefined)
      .map((f) => f.name)
      .join(", ")}.`,
  `Functions with several arguments: ${EXPRESSION_FUNCTIONS.flatMap((f) => (f.signature === undefined ? [] : [f.signature])).join(", ")}. ` +
    'Over the model\'s own curve and domain, riemann_left($n), trapezoid($n) and integral are shorthands (e.g. derived: {"est": "riemann_left($n)"}).',
  "",
  "Minimal valid spec (shows as is):",
  "",
  "```json",
  JSON.stringify(MINIMAL_SPEC),
  "```",
  "",
  'Each aporia_guide(topic="scenes.<representation>") lists its primitives with their prop shapes and one complete example.',
];

const tableLines = (): string[] => [
  "## Representations",
  "",
  "Choose by what must be understood, not by the topic. General rules:",
  ...GENERAL_RULES.map((rule) => `- ${rule}`),
  "",
  "| Representation | Layer | When |",
  "| --- | --- | --- |",
  ...REPRESENTATIONS.map(
    (rep) => `| \`${rep.id}\` ${rep.title} | ${String(rep.layer)} | ${rep.when} |`,
  ),
  "| — | — | Nothing visual helps: no figure. |",
];

const libraryLines = (library: ReadonlyMap<string, LibraryScene>): string[] => [
  "## Library",
  "",
  "Ready, validated figures: aporia_show scene=<id> shows it with no composing. Check here first.",
  "",
  "| scene | Title | Representation |",
  "| --- | --- | --- |",
  ...[...library.values()].map(
    (scene) => `| \`${scene.id}\` | ${scene.title} | ${scene.representation} |`,
  ),
];

/** The text of aporia_guide topic "scenes". O(representations + library). */
export const scenesOverview = (library: ReadonlyMap<string, LibraryScene>): string =>
  ["# Scenes", "", ...ANATOMY, "", ...tableLines(), "", ...libraryLines(library)].join("\n");
