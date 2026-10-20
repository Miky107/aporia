import { isRecord } from "../props/read.js";
import type { Lang } from "../i18n/lang.js";
import { messagesOf } from "../i18n/messages.js";

/** Sentence describing the model of a scene that cannot be drawn, whatever state the spec is in. */
export function describeModel(spec: unknown, lang: Lang): string {
  const words = messagesOf(lang);
  const model = isRecord(spec) && isRecord(spec["model"]) ? spec["model"] : undefined;
  const kind = typeof model?.["kind"] === "string" ? model["kind"] : words.unknownKind;
  const expr = typeof model?.["expr"] === "string" ? model["expr"] : undefined;
  return words.modelSentence(kind, expr);
}

export const text = (reasons: readonly string[], spec: unknown, lang: Lang): string => {
  const words = messagesOf(lang);
  return `${words.drawFailed} ${describeModel(spec, lang)} ${reasons.length === 0 ? "" : words.reasonSentence(reasons.join("; "))}`.trim();
};
