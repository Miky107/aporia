import { isRecord } from "../props/read.js";
import { message } from "../a11y/template.js";
import { templateOf, type Locale } from "../i18n/locale.js";

/** Sentence describing the model of a scene that cannot be drawn, whatever state the spec is in. */
export function describeModel(spec: unknown, locale: Locale): string {
  const model = isRecord(spec) && isRecord(spec["model"]) ? spec["model"] : undefined;
  const kind =
    typeof model?.["kind"] === "string" ? model["kind"] : templateOf(locale, "model.unknownKind");
  const expr = typeof model?.["expr"] === "string" ? model["expr"] : undefined;
  return expr === undefined
    ? message("model.sentence", { kind }, locale)
    : message("model.sentenceWithExpr", { kind, expr }, locale);
}

/** O(1) Alt text of a figure that cannot be drawn: what failed and the model. The verifier reasons stay in `degradation.reasons`. */
export const text = (spec: unknown, locale: Locale): string =>
  `${templateOf(locale, "figure.drawFailed")} ${describeModel(spec, locale)}`;
