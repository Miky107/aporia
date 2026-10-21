import type {
  NotebookSummary,
  NotebookSummaryInput,
  RetentionInterpretation,
  RetentionInterpretInput,
  RetentionQuestion,
  RetentionQuestionInput,
  RetentionReply,
  RetentionReplyInput,
} from "@aporia/core/generated";

/**
 * The model calls behind the notebook and review features. Implementations validate their output against the
 * generated contract schemas; callers receive typed values only.
 */
export interface NotebookModel {
  summarize(input: NotebookSummaryInput): Promise<NotebookSummary>;
  retentionQuestion(input: RetentionQuestionInput): Promise<RetentionQuestion>;
  interpretAnswer(input: RetentionInterpretInput): Promise<RetentionInterpretation>;
  replyTo(input: RetentionReplyInput): Promise<RetentionReply>;
}
