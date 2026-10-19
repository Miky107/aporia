import { type CheckResult } from "../../report/types";
import { gradeExpectations } from "../l1/grade-case";
import type { GoldenTurn } from "./session-schema";

/** Grades one turn's output against the turn's expectations, using the same graders as L1. */
export function checkTurn(sessionId: string, index: number, turn: GoldenTurn, output: unknown): CheckResult {
  return gradeExpectations(`${sessionId}#turn-${String(index + 1)}`, turn, output);
}
