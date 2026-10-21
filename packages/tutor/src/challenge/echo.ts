import { candidatesIn, chunksOf, fold } from "./answer-parse.js";
import { stepHolds } from "./step-check.js";

/**
 * Which steps of a person's work a reply quotes back. A reply that does so on a step that is right turns a correct
 * attempt into a doubt (ADR-008: the speech never reads as a verdict, least of all a wrong one). Pure and generic: a
 * step is an operand-operator-operand term such as `0·4`, taken only from equality chains that hold.
 */

const PIECE = /\d+(?:[.,]\d+)?|[()]|[*×·⋅/÷+\-^]/gu;
const OPERATOR = /^[*×·⋅/÷+\-^]$/u;
const NUMBER = /^\d/u;

/** The term as compared: accents, case, spacing and the choice of multiplication sign do not matter. */
export function termKey(text: string): string {
  return fold(text)
    .replace(/\s+/gu, "")
    .replace(/[×·⋅]/gu, "*")
    .replace(/÷/gu, "/")
    .replace(/(\d),(\d)/gu, "$1.$2");
}

const ADDITIVE = /^[+-]$/u;

/** A sum or difference is a term only when no product or power takes one of its operands (`3+3` in `3+3·4` is not one). */
function standsAlone(pieces: readonly string[], at: number): boolean {
  if (!ADDITIVE.test(pieces[at + 1] ?? "")) return true;
  const before = pieces[at - 1] ?? "";
  const after = pieces[at + 3] ?? "";
  const binds = (piece: string): boolean => OPERATOR.test(piece) && !ADDITIVE.test(piece);
  return !binds(before) && !binds(after);
}

/** Every adjacent number-operator-number term of a text, so `12+0+10` yields `12+0` and `0+10`. */
function termsIn(text: string): string[] {
  const pieces = fold(text).match(PIECE) ?? [];
  const terms: string[] = [];
  for (let at = 0; at + 2 < pieces.length; at += 1) {
    const [left, operator, right] = [pieces[at] ?? "", pieces[at + 1] ?? "", pieces[at + 2] ?? ""];
    const shaped = NUMBER.test(left) && OPERATOR.test(operator) && NUMBER.test(right);
    if (shaped && standsAlone(pieces, at)) terms.push(termKey(`${left}${operator}${right}`));
  }
  return terms;
}

/** Every number a text states, by every way its separators can be read (a list reads each comma as a separator). */
export function numbersStated(text: string): number[] {
  return candidatesIn(fold(text), true).flatMap((candidate) =>
    candidate.map((reading) => reading.value),
  );
}

/** Equality chains of the attempt that hold, one per sentence, line or clause. */
const soundChains = (answer: string): string[] =>
  chunksOf(answer)
    .flatMap((chunk) => chunk.split(/\s*;\s*|,\s+/u))
    .filter((chain) => stepHolds(chain));

/** The terms of the attempt's sound steps, minus any the problem itself states (a person did not write those). */
export function soundTerms(answer: string, problem: string): string[] {
  const stated = new Set(termsIn(problem));
  const terms = soundChains(answer).flatMap((chain) => termsIn(chain));
  return [...new Set(terms)].filter((term) => !stated.has(term));
}

function quotes(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\/-]/gu, "\\$&");
  return new RegExp(`(?<![\\d.])${escaped}(?!\\d|\\.\\d)`, "u").test(termKey(text));
}

/** The sound steps of the attempt that the reply quotes back, as the person wrote them (a step to ask about is not one). */
export function echoedSteps(
  answer: string,
  problem: string,
  reply: string,
  focus: string | null = null,
): string[] {
  const asked = focus === null ? [] : termsIn(focus);
  return soundTerms(answer, problem).filter((term) => !asked.includes(term) && quotes(reply, term));
}
