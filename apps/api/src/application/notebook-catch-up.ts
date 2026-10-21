import type { ProjectionState } from "../domain/notebook/entry.js";
import { project, type ProjectableEvent } from "../domain/notebook/projector.js";
import type { LearnerEventLog } from "../ports/learner-events.js";
import type { NotebookStore, RememberedUtterance } from "../ports/notebook.js";

/** Events folded into the projection per call. A longer backlog is read by the next call. */
export const CATCH_UP_BATCH = 200;

const USER_UTTERANCE = "user.utterance";

/**
 * Folds the owner's new events into the stored projection, one bounded batch per call. Idempotent: an event already
 * projected adds nothing, so concurrent or repeated calls converge.
 */
export async function catchUpProjection(
  store: NotebookStore,
  events: LearnerEventLog,
  ownerId: string,
): Promise<ProjectionState> {
  const state = await store.loadProjection(ownerId);
  const batch = await events.listAfter(ownerId, state.cursor, CATCH_UP_BATCH);
  if (batch.length === 0) return state;
  const heard = await store.utterancesById(ownerId, referencedUtteranceIds(batch));
  const next = project(state, batch, { utteranceText: (id) => heard.get(id) });
  await store.rememberUtterances(ownerId, utterancesIn(batch));
  await store.saveProjection(ownerId, next);
  return next;
}

/** Utterance ids that interpretation and question events point at, so the projector can quote them. */
function referencedUtteranceIds(batch: readonly ProjectableEvent[]): string[] {
  const ids = new Set<string>();
  for (const event of batch) {
    const utteranceId = event.payload["utteranceId"];
    if (typeof utteranceId === "string") ids.add(utteranceId);
  }
  return [...ids];
}

/** The texts of the learner's utterances in the batch, kept for later batches. */
function utterancesIn(batch: readonly ProjectableEvent[]): RememberedUtterance[] {
  const remembered: RememberedUtterance[] = [];
  for (const event of batch) {
    const text = event.payload["text"];
    if (event.type === USER_UTTERANCE && typeof text === "string")
      remembered.push({ id: event.id, text });
  }
  return remembered;
}
