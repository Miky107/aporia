import { JudgeInputSchema, JudgeVerdictSchema, PROMPTS, type JudgeInput, type JudgeVerdict } from "@aporia/core/generated";
import type { TaskDefinition } from "@aporia/model-runtime";
import { z } from "zod";
import { dump, str } from "../executors/runtime/access";
import { contractOf } from "../executors/runtime/contract";

export type JudgeTask = TaskDefinition<JudgeInput, JudgeVerdict>;

/** Version of the rubric (`contracts/prompts/judge.rubric.yaml`); recorded with every verdict. */
export const RUBRIC_VERSION: number = PROMPTS["judge.rubric"].version;

/** The rubric as a runtime task: the case and the output under review in, a verdict out. The output is untrusted data. */
export const judgeTask: JudgeTask = {
  contract: contractOf("judge.rubric", null),
  input: JudgeInputSchema,
  output: { kind: "object", schema: JudgeVerdictSchema, jsonSchema: z.toJSONSchema(JudgeVerdictSchema, { io: "output", unrepresentable: "any" }), streamPaths: [] },
  vars: (request) => ({
    caseId: request.caseId,
    task: request.task,
    lang: request.lang,
    "case.input": dump(request.input),
    "case.oracle": dump(request.oracle),
    actual: { untrusted: str(request.actual) },
    outputContract: "",
  }),
};
