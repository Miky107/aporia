import { FSRS_GRADE, type FsrsGrade } from "./fsrs.js";

/** What the person's answer reaches, as read by the notebook model (contracts/schemas/retention-interpretation). */
export type RetentionOutcome = "none" | "partial" | "full" | "unclear";

/** Doubt the person expressed. Metacognitive evidence, never a grade. */
export type Certainty = "low" | "medium" | "high";

/**
 * Maps an interpretation to the scheduler grade: none is Again, partial is Hard, full is Good, or Easy when the
 * person was certain. An unclear answer has no grade (null): the schedule does not change and the learner is asked
 * one closed clarification instead (ADR-023). Grades never leave the server.
 */
export function gradeFor(outcome: RetentionOutcome, certainty: Certainty): FsrsGrade | null {
  switch (outcome) {
    case "none":
      return FSRS_GRADE.again;
    case "partial":
      return FSRS_GRADE.hard;
    case "full":
      return certainty === "high" ? FSRS_GRADE.easy : FSRS_GRADE.good;
    case "unclear":
      return null;
  }
}
