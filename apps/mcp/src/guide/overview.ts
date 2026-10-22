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
  '  - model.derived: {name: "<expression>"}: values computed from the params; {expr, label, unit, chip: true} also draws it as a chip at the top of the figure.',
  "  - model.checks: optional, [] when absent; assertions that must hold, e.g. [{at: {x: 0}, expect: {y: 1}}].",
  '- primitives (required): [{type, id, ...props}], 1 to 12. ids are lowercase: a-z, 0-9, "-" and "_". A mark on axes says on: "<axes id>".',
  '- layout: {arrange: "row"|"column", regions: [{id, primitives: ["<primitive id>"]}]}. Keep each frame and its overlays in the same region. For authored coordinates inside one drawing, use illustration or sandbox.',
  '- interaction: optional, at most 6 controls: [{kind: slider|stepper|toggle|select|play, label, sets: "<param>"}]; range and step come from the param.',
  '  - {kind: "drag", capture: "<point id>", sets: "<param>", setsY?: "<param>", label}: the person moves the mark itself (setsY: in 2D); up to 8 drags, not counted as controls.',
  "- question: optional, the prediction asked in chat: {text, expects: {kind: direction|value|order|shape|choice_free|span_ref|form|stance}, probe?}.",
  '  - probe {readout, param, from, to} lets the server compute the truth; that readout carries revealAfter: "prediction".',
  '  - tables, readouts, callouts and prediction overlays wait for the prediction; a table the question is asked about, or callouts that only name parts, set revealAfter: "never" to show before the answer.',
  "",
  'Expressions: "$name" reads a param or a derived value (radius: "$r", value: "$area"); "<id>.<value>" reads a value a primitive computes ("sim.v" for a simulation state). Expressions use x, $params, pi, + - * / ^ and the functions ' +
    `${EXPRESSION_FUNCTIONS.filter((f) => f.signature === undefined)
      .map((f) => f.name)
      .join(", ")}.`,
  `Functions with several arguments: ${EXPRESSION_FUNCTIONS.flatMap((f) => (f.signature === undefined ? [] : [f.signature])).join(", ")}. ` +
    'Over the model\'s own curve and domain, riemann_left($n), trapezoid($n) and integral are shorthands (e.g. derived: {"est": "riemann_left($n)"}).',
  'Up to 24 derived values, each ≤ 400 characters, may read each other (no cycles). Conditions: < <= > >= == !=, && ||, and "cond ? a : b" (nest with parentheses). A curve domain end may be an expression ("$x0 + 1").',
  'Any text prop takes {{expr}} or {{expr | digits}} slots ("P {{$p | 1}} mW", "{{$on ? \'open\' : \'shut\'}}"); toneWhen: {when: "<expr>", then: "<tone>", else?: "<tone>"} switches a mark\'s tone each frame.',
  "",
  "Syntax-only minimal spec (valid, not a finished explanation or a universal template):",
  "",
  "```json",
  JSON.stringify(MINIMAL_SPEC),
  "```",
  "",
  'Each aporia_guide(topic="scenes.<representation>") lists relevant primitives and an API example. For exact property meanings and unabridged nested fields, read aporia_guide(topic="primitive.<type>"), such as primitive.grid or primitive.illustration.',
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
  "Ready, structurally validated figures: aporia_show scene=<id> shows it with no composing. Use one only when its model and evidence fit the current question; inspect it for this use.",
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
