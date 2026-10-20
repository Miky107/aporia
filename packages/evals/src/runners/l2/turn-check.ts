import { type CheckResult } from "../../report/types";
import { gradeExpectations } from "../l1/grade-case";
import type { GoldenTurn } from "./session-schema";
import type { TurnView } from "./turn-view";

/** Grades one turn's view against the turn's expectations, using the same graders as L1. */
export function checkTurn(sessionId: string, index: number, turn: GoldenTurn, view: TurnView): CheckResult {
  return gradeExpectations(`${sessionId}#turn-${String(index + 1)}`, turn, view, {
    ...(turn.oracle === undefined ? {} : { oracle: turn.oracle }),
    input: { user: turn.user },
  });
}
