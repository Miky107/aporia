import type { JudgeInput } from "@aporia/core/generated";
import type { ExecJudge } from "../domain/exec";

/** Port: asks a model to apply the rubric to one tutor output. Throws when the judge call fails. */
export type Judge = (request: JudgeInput, signal: AbortSignal) => Promise<ExecJudge>;
