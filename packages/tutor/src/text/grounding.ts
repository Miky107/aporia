/**
 * Grounding (plan.turn `asks`): a closing question may rely only on concepts the person has seen or written in this turn.
 * Deterministic and cheap on purpose: a concept counts as introduced when its normalized name appears in the text the
 * person has been shown (the explanation so far, the scene's concept ids) or in their own words. A substring match is
 * deliberately lenient ("bloque" covers "bloques"); it exists to catch a question built on a term nobody introduced.
 */

/** Lowercase, accents and punctuation removed: "Bloque_de-memoria" and "bloque de memoria" compare equal. */
export const normalizeTerm = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export interface Grounding {
  /** Concept keys the closing question relies on, as the planner declared them. */
  readonly asks: readonly string[];
  /** Concept ids of the scene the plan asked for; once shown, they count as introduced. */
  readonly conceptIds?: readonly string[] | undefined;
}

/** The asked concepts that nothing shown or said so far introduces. Empty means the question is grounded. */
export function ungroundedAsks(
  grounding: Grounding,
  shown: readonly string[],
  learnerText: string,
): string[] {
  const seen = normalizeTerm([...shown, learnerText, ...(grounding.conceptIds ?? [])].join(" "));
  return grounding.asks.filter((ask) => {
    const term = normalizeTerm(ask);
    return term === "" || !seen.includes(term);
  });
}

/** True when the sentence closes with a question mark (optionally followed by closing quotes or brackets). */
export const isQuestionSentence = (text: string): boolean => /\?["'”»)\]]*$/.test(text.trim());
