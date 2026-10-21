import {
  CurriculumDraftSchema,
  CurriculumInputSchema,
  type PromptId,
} from "@aporia/core/generated";
import type { TaskDefinition, TemplateVars } from "@aporia/model-runtime";
import { z } from "zod";
import { DEFAULT_LANG } from "../domain/lang.js";
import { contractOf, jsonSchemaOf } from "./contract.js";

/** Callers that know the language (the thread, the job) pass it as `lang`; without it the prompt uses the product default. */
const CurriculumTaskInputSchema = CurriculumInputSchema.extend({ lang: z.string().optional() });

export type CurriculumTaskInput = z.output<typeof CurriculumTaskInputSchema>;
export type CurriculumDraft = z.output<typeof CurriculumDraftSchema>;

/**
 * curriculum.compile (ADR-036, SPEC-07). The outline and the document are untrusted material and reach the model
 * only through the untrusted slots; the existing keys are ours and go in the state block.
 */
export const curriculumCompileTask: TaskDefinition<CurriculumTaskInput, CurriculumDraft> = {
  contract: contractOf("curriculum.compile" satisfies PromptId),
  input: CurriculumTaskInputSchema,
  output: {
    kind: "object",
    schema: CurriculumDraftSchema,
    jsonSchema: jsonSchemaOf(CurriculumDraftSchema),
    streamPaths: [],
  },
  vars: (input): TemplateVars => ({
    lang: input.lang ?? DEFAULT_LANG,
    "request.goal": input.goal,
    "request.existingKeys": JSON.stringify(input.existingKeys ?? []),
    "request.outline": { untrusted: JSON.stringify(input.outline) },
    "request.document": { untrusted: input.document },
    outputContract: "",
  }),
};
