import { TURN_LIMITS } from "@aporia/core/generated";
import { gradeLang } from "../graders/text/lang";
import { gradeOneQuestion } from "../graders/text/one-question";
import { gradeVerdictLexicon } from "../graders/text/verdict-lexicon";
import type { GradeResult } from "../graders/types";
import { figureRefProblems } from "./figure-refs";
import type { Language } from "./persona";
import type { SessionRun, TurnRecord } from "./session";

/** One named check: a turn's question form, or the session's turn budget. */
export interface NamedGrade {
  readonly id: string;
  readonly pass: boolean;
  readonly score: number;
  readonly details: string;
}

const fromResult = (id: string, grade: GradeResult): NamedGrade => ({
  id,
  pass: grade.pass,
  score: grade.score,
  details: grade.details,
});
const check = (id: string, pass: boolean, failure: string): NamedGrade => ({
  id,
  pass,
  score: pass ? 1 : 0,
  details: pass ? "ok" : failure,
});

/** The checks on one turn: question form, verdict words, language, figure references, model-call budget and completion. */
export function gradeTurn({
  turn,
  lang,
  known,
}: {
  readonly turn: TurnRecord;
  readonly lang: Language;
  readonly known: ReadonlySet<string>;
}): NamedGrade[] {
  const { say } = turn;
  const figures = figureRefProblems({ say, refs: turn.momentRefs, known });
  return [
    fromResult("one-question", gradeOneQuestion(null, { move: turn.move, say })),
    fromResult("verdict-lexicon", gradeVerdictLexicon(null, { say })),
    fromResult("lang", gradeLang({ lang }, { say })),
    check("figure-refs", figures.length === 0, figures.join("; ")),
    check(
      "model-calls",
      turn.calls <= TURN_LIMITS.maxModelCalls,
      `${String(turn.calls)} model calls, limit ${String(TURN_LIMITS.maxModelCalls)}`,
    ),
    check("turn-completed", turn.status === "done", `turn ended as ${turn.status}`),
  ];
}

/** Every grade of a session: each turn's checks prefixed by its number, then the session's turn count. */
export function gradeRun({
  run,
  maxTurns,
}: {
  readonly run: SessionRun;
  readonly maxTurns: number;
}): NamedGrade[] {
  const perTurn = run.turns.flatMap((turn) =>
    gradeTurn({ turn, lang: run.persona.language, known: run.momentIds }).map((grade) => ({
      ...grade,
      id: `turn-${String(turn.index + 1)}:${grade.id}`,
    })),
  );
  const count = run.turns.length;
  return [
    ...perTurn,
    check("turn-count", count <= maxTurns, `${String(count)} turns, limit ${String(maxTurns)}`),
  ];
}
