import type { ProjectableEvent } from "../domain/notebook/projector.js";

/** A stored event as the notebook reads it. Events are read learner-wide, oldest first. */
export type LearnerEvent = ProjectableEvent;

export interface LearnerEventLog {
  /**
   * Events recorded after `afterId` (ULID order, so id order is time order), oldest first, at most `limit`. A null
   * `afterId` reads from the first event.
   */
  listAfter(
    ownerId: string,
    afterId: string | null,
    limit: number,
  ): Promise<readonly LearnerEvent[]>;
}
