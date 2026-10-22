import { PRIMITIVES } from "../catalog/index.js";

/**
 * Every text the runtime writes itself, in English: key -> template with `{name}` slots. Text the person reads in a
 * figure is written by the model inside the spec; this catalog only covers what the runtime adds (titles, fallbacks,
 * alt text, table headers, unit words). A host passes model-authored translations by key in `RenderOptions.messages`.
 * Counted words carry one key per `Intl.PluralRules` category (`.one`, `.other`, ...), `.other` being the fallback.
 */
const RUNTIME = {
  "figure.title": "Figure",
  "figure.unavailable": "This figure is not available right now.",
  "figure.drawFailed": "The figure could not be drawn.",
  "figure.tableIntro": "Table of the model's values.",
  "model.sentence": "Model of type {kind}.",
  "model.sentenceWithExpr": "Model of type {kind} with expression {expr}.",
  "model.unknownKind": "unknown",
  "model.itself": "of the model",
  "describe.hidden": "?",
  "value.yes": "yes",
  "value.no": "no",
  "number.nan": "undefined",
  "number.infinity": "infinity",
  "number.negativeInfinity": "negative infinity",
  "word.none": "none",
  "word.value": "value",
  "word.drawn": "drawn",
  "word.theFigure": "the figure",
  "trend.constant": "constant",
  "trend.rising": "rising",
  "trend.falling": "falling",
  "trend.mixed": "with ups and downs",
  "prediction.yours": "your prediction {value}",
  "prediction.differs": "your prediction {value} differs (Δ {delta})",
  "prediction.matches": "your prediction {value} matches (Δ {delta})",
  "prediction.shapeDiffers": "your drawing strays from the curve (gap {delta})",
  "prediction.shapeMatches": "your drawing follows the curve (gap {delta})",
  "column.id": "Id",
  "column.text": "Text",
  "column.role": "Role",
  "column.relation": "Relation",
  "column.date": "Date",
  "column.event": "Event",
  "column.sincePrevious": "Since the previous",
  "column.category": "Category",
  "column.value": "Value",
  "column.row": "Row",
  "column.number": "#",
  "column.part": "Part",
  "column.flowsTo": "Flows to",
  "column.fragment": "Fragment",
  "column.linksTo": "Links to",
  "column.node": "Node",
  "column.label": "Label",
  "column.neighbors": "Neighbors",
  "column.provenance": "Origin",
  "column.object": "Object",
  "column.shape": "Shape",
  "prov.person": "you said",
  "prov.person-figure": "you drew",
  "prov.measured": "measured",
  "prov.assumed": "assumed",
  "prov.source": "source",
  "prov.computed": "computed",
  "prov.aporia": "Aporia",
  "unit.days": "days",
  "argument.supports": "supports",
  "argument.rebuts": "rebuts",
  "argument.claim": "claim",
  "argument.ground": "ground",
  "argument.warrant": "warrant",
  "argument.rebuttal": "rebuttal",
  "argument.hiddenRow": "(hidden)",
  "argument.hiddenMark": "?",
  "argument.pending": "to complete",
  "automaton.accepting": "{state} (accepting)",
  "automaton.start": "start {state}",
  "automaton.input": "input {word}",
  "automaton.accepted": "accepted",
  "automaton.rejected": "rejected",
} as const;

/** A key of the runtime catalog, or `describe.<primitive type>` for a primitive's alt-text template. */
export type MessageKey = keyof typeof RUNTIME | `describe.${string}`;

/** O(types) The describe template of every primitive contract, keyed `describe.<type>`. */
const describeTemplates = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(PRIMITIVES).map(([type, meta]) => [`describe.${type}`, meta.a11y.describe]),
  );

/** The one English catalog; the server collects it so the model can translate it once per project. */
export const MESSAGES: Readonly<Record<string, string>> = Object.freeze({
  ...describeTemplates(),
  ...RUNTIME,
});
