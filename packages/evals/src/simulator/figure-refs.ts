const FIGURE_NOUN =
  /\b(figure|diagram|graph|chart|picture|image|plot|figura|diagrama|gr[aá]fica|gr[aá]fico|imagen|dibujo)s?\b/i;
const RAW_MARKER = /\[\[fig/i;
/** Question fragments: the text from the previous sentence break up to a question mark. */
const QUESTION = /[^.!?¿]*\?/g;

export interface FigureRefInput {
  /** The learner-facing text of the turn. */
  readonly say: string;
  /** The `momentRef`s the turn's deltas carried. */
  readonly refs: readonly string[];
  /** Ids of the moments the session created. */
  readonly known: ReadonlySet<string>;
}

/** Problems with one turn's figure references; none means they are valid. */
export function figureRefProblems({ say, refs, known }: FigureRefInput): string[] {
  const problems = refs
    .filter((ref) => !known.has(ref))
    .map((ref) => `moment ref ${ref} names no moment of this session`);
  if (RAW_MARKER.test(say)) problems.push("raw figure marker in learner text");
  const questions = say.match(QUESTION) ?? [];
  if (known.size === 0 && questions.some((question) => FIGURE_NOUN.test(question))) {
    problems.push("a question points at a figure, but the session has none");
  }
  return problems;
}
