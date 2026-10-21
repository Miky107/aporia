import {
  NotebookSummaryInputSchema,
  NotebookSummarySchema,
  RetentionInterpretInputSchema,
  RetentionInterpretationSchema,
  RetentionQuestionInputSchema,
  RetentionQuestionSchema,
  RetentionReplyInputSchema,
  RetentionReplySchema,
} from "@aporia/core/generated";
import type { TaskDefinition, TemplateVars } from "@aporia/model-runtime";
import type { z } from "zod";
import { contractOf, jsonSchemaOf } from "./contract.js";

/** Notebook and retention tasks: the thread summary after a session, then the review question, its reading and its reply. */

type Def<I, O> = TaskDefinition<I, O>;
type Out<S extends z.ZodType> = z.output<S>;

/** Provider-agnostic: the request builder adds the schema block for the prompted strategy, so the slot stays empty. */
const OUTPUT_CONTRACT = "";

/** Structured object output: the zod schema parses the reply, its JSON Schema goes into the request. */
function objectOutput(schema: z.ZodType): Def<never, never>["output"] {
  return {
    kind: "object",
    schema: schema as never,
    jsonSchema: jsonSchemaOf(schema),
    streamPaths: [],
  };
}

type NotebookIn = z.output<typeof NotebookSummaryInputSchema>;
/** The previous summary is state; the new session's turns are literal and untrusted, each prefixed with its event id so the model can cite it. */
export const notebookSummaryTask: Def<NotebookIn, Out<typeof NotebookSummarySchema>> = {
  contract: contractOf("notebook.summary"),
  input: NotebookSummaryInputSchema,
  output: objectOutput(NotebookSummarySchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    previous: input.previous ?? "",
    turns: {
      untrusted: input.events
        .map((event) => `[${event.eventId}] ${event.role}: ${event.text}`)
        .join("\n"),
    },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type QuestionIn = z.output<typeof RetentionQuestionInputSchema>;
/** The figure title and concept label are state; the learner's own words are untrusted. */
export const retentionQuestionTask: Def<QuestionIn, Out<typeof RetentionQuestionSchema>> = {
  contract: contractOf("retention.question"),
  input: RetentionQuestionInputSchema,
  output: objectOutput(RetentionQuestionSchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    "moment.title": input.moment.title,
    conceptLabel: input.conceptLabel ?? "",
    learnerWords: { untrusted: input.learnerWords.join("\n") },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type InterpretIn = z.output<typeof RetentionInterpretInputSchema>;
/** The question is state; the person's answer is untrusted data and is never graded here, only read. */
export const retentionInterpretTask: Def<InterpretIn, Out<typeof RetentionInterpretationSchema>> = {
  contract: contractOf("retention.interpret"),
  input: RetentionInterpretInputSchema,
  output: objectOutput(RetentionInterpretationSchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    question: input.question,
    answer: { untrusted: input.answer },
    outputContract: OUTPUT_CONTRACT,
  }),
};

type ReplyIn = z.output<typeof RetentionReplyInputSchema>;
/** The mode and the clarification are state chosen by the interpretation; the answer is untrusted. */
export const retentionReplyTask: Def<ReplyIn, Out<typeof RetentionReplySchema>> = {
  contract: contractOf("retention.reply"),
  input: RetentionReplyInputSchema,
  output: objectOutput(RetentionReplySchema),
  vars: (input): TemplateVars => ({
    lang: input.lang,
    mode: input.mode,
    question: input.question,
    clarificationHint: input.clarificationHint ?? "",
    answer: { untrusted: input.answer },
    outputContract: OUTPUT_CONTRACT,
  }),
};
