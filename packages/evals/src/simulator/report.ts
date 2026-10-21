import type { CheckResult, RunReport } from "../report/types";
import type { NamedGrade } from "./graders";
import { tagsOf, type Persona } from "./persona";
import type { SessionRun } from "./session";

export const SIMULATE_TASK = "simulate";

/** The persona's check: it passes when every grade passes. The move sequence and grader results travel with it. */
export function personaCheck({
  run,
  grades,
}: {
  readonly run: SessionRun;
  readonly grades: readonly NamedGrade[];
}): CheckResult {
  const failures = grades.filter((grade) => !grade.pass);
  const pass = failures.length === 0;
  return {
    id: run.persona.id,
    pass,
    score: grades.length === 0 ? 0 : (grades.length - failures.length) / grades.length,
    details: pass
      ? `${String(run.turns.length)} turns, all graders passed`
      : failures.map((grade) => `${grade.id}: ${grade.details}`).join("; "),
    task: SIMULATE_TASK,
    tags: tagsOf(run.persona),
    graders: grades.map(({ id, pass: ok, score }) => ({ id, pass: ok, score })),
    moves: run.turns.map((turn) => turn.move),
  };
}

/** A persona whose session threw: a failing check that names the error. */
export function errorCheck({
  persona,
  error,
}: {
  readonly persona: Persona;
  readonly error: unknown;
}): CheckResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    id: persona.id,
    pass: false,
    score: 0,
    details: `session failed: ${message}`,
    task: SIMULATE_TASK,
    tags: tagsOf(persona),
  };
}

export function simulationReport({
  results,
  notes,
}: {
  readonly results: readonly CheckResult[];
  readonly notes: readonly string[];
}): RunReport {
  return { level: "simulate", results, notes };
}
