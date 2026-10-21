import type { Moment } from "@aporia/core/generated";
import type { Page, PageRequest } from "../domain/cursor.js";
import type { MomentRef } from "../domain/moment/moment.js";

/** A moment with the time it was produced, which orders the keyset pages (newest first). */
export interface MomentPage extends MomentRef {
  readonly createdAt: Date;
}

/** A moment with its figure: the scene it was produced with and the control value at that time. */
export interface MomentFigure extends MomentPage {
  readonly spec: Moment["spec"];
  readonly userParams: Moment["userParams"];
}

export interface MomentPageReader {
  /** Moments of one thread, newest first. The cursor is the nextCursor of the previous page. */
  listPage(ownerId: string, threadId: string, request: PageRequest): Promise<Page<MomentPage>>;
  /** The newest moment of the thread with its figure, or null when it has none. */
  latest(ownerId: string, threadId: string): Promise<MomentFigure | null>;
}
