import {
  NotebookSummarySchema,
  RetentionInterpretationSchema,
  RetentionQuestionSchema,
  RetentionReplySchema,
  type NotebookSummary,
  type NotebookSummaryInput,
  type RetentionInterpretation,
  type RetentionInterpretInput,
  type RetentionQuestion,
  type RetentionQuestionInput,
  type RetentionReply,
  type RetentionReplyInput,
} from "@aporia/core/generated";
import type { Certainty, RetentionOutcome } from "../../domain/retention/grading.js";
import type { NotebookModel } from "../../ports/notebook-model.js";

const SUMMARY_MAX = 900;
const SPAN_MAX = 200;

export interface FakeNotebookOptions {
  /** The outcome every answer is read as. Defaults to "full". */
  readonly outcome?: RetentionOutcome;
  /** The certainty every answer is read with. Defaults to "medium". */
  readonly certainty?: Certainty;
}

/**
 * Deterministic stand-in for the notebook model, for tests and runs without a model. Every output is parsed against
 * its contract schema, so a shape the contract forbids fails here first. The text it writes carries no verdict,
 * grade or score.
 */
export function createFakeNotebookModel(options: FakeNotebookOptions = {}): NotebookModel {
  const outcome = options.outcome ?? "full";
  const certainty = options.certainty ?? "medium";
  return {
    summarize: (input) => Promise.resolve(NotebookSummarySchema.parse(summaryOf(input))),
    retentionQuestion: (input) => Promise.resolve(RetentionQuestionSchema.parse(questionOf(input))),
    interpretAnswer: (input) =>
      Promise.resolve(
        RetentionInterpretationSchema.parse(interpretationOf(input, outcome, certainty)),
      ),
    replyTo: (input) => Promise.resolve(RetentionReplySchema.parse(replyOf(input))),
  };
}

function summaryOf(input: NotebookSummaryInput): NotebookSummary {
  const learner = input.events.filter((event) => event.role === "learner");
  const heard = learner
    .map((event) => event.text)
    .join(" ")
    .slice(0, SUMMARY_MAX);
  const text = heard.length > 0 ? heard : (input.previous ?? "");
  return {
    text: text.length > 0 ? text : "No notes yet.",
    eventIds: learner.map((event) => event.eventId),
  };
}

function questionOf(input: RetentionQuestionInput): RetentionQuestion {
  return { question: `What is the main idea of ${input.moment.title}, in your own words?` };
}

function interpretationOf(
  input: RetentionInterpretInput,
  outcome: RetentionOutcome,
  certainty: Certainty,
): RetentionInterpretation {
  const unclear = outcome === "unclear";
  return {
    certainty,
    clarificationHint: unclear ? "Which part of the idea do you mean?" : null,
    needsClarification: unclear,
    outcome,
    span: unclear || outcome === "none" ? null : input.answer.slice(0, SPAN_MAX),
  };
}

function replyOf(input: RetentionReplyInput): RetentionReply {
  switch (input.mode) {
    case "clarify":
      return { reply: input.clarificationHint ?? "Which part do you mean?" };
    case "follow_up":
      return { reply: "Keep going: what connects this to the next figure?" };
    case "move_on":
      return { reply: "Let's move on to the next figure." };
  }
}
