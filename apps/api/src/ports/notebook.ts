import type { ProjectionState } from "../domain/notebook/entry.js";

export interface RememberedUtterance {
  readonly id: string;
  readonly text: string;
}

/** The rolling summary of one thread, merged after each session ends. */
export interface ThreadSummary {
  readonly text: string;
  readonly lang: string;
  readonly updatedAt: Date;
  /** Id of the last learner event this summary has read, in event order. Null before the first summary. */
  readonly throughEventId: string | null;
  /** Ids of the input events the text relies on. Only ids that were in the input are kept. */
  readonly eventIds: readonly string[];
}

/**
 * Per-learner notebook state: the projection of the event log, the utterance texts the projector needs across
 * batches, and the per-thread summaries. Everything is scoped to the owner.
 */
export interface NotebookStore {
  loadProjection(ownerId: string): Promise<ProjectionState>;
  saveProjection(ownerId: string, state: ProjectionState): Promise<void>;
  rememberUtterances(ownerId: string, utterances: readonly RememberedUtterance[]): Promise<void>;
  utterancesById(ownerId: string, ids: readonly string[]): Promise<ReadonlyMap<string, string>>;
  loadSummary(ownerId: string, threadId: string): Promise<ThreadSummary | null>;
  saveSummary(ownerId: string, threadId: string, summary: ThreadSummary): Promise<void>;
}
