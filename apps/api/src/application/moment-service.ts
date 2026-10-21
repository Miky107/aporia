import { pageRequestOf } from "../domain/cursor.js";
import { notFound } from "../domain/errors.js";
import { MOMENT_FOCUS_EVENT, MOMENT_PIN_EVENT } from "../domain/events/catalog.js";
import type { MomentRef } from "../domain/moment/moment.js";
import { pinMoment } from "../domain/moment/pin.js";
import type { MomentFigure, MomentPage, MomentPageReader } from "../ports/moment-pages.js";
import type { Clock } from "../ports/runtime.js";
import type { MomentReader } from "../ports/repositories.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { ReviewService } from "./review-service.js";
import type { SessionService } from "./session-service.js";
import type { ThreadService } from "./thread-service.js";

export const MOMENT_PAGE_DEFAULT = 50;
export const MOMENT_PAGE_MAX = 200;

/** One page of a thread's moments, newest first, and the thread's newest moment. */
export interface MomentList {
  readonly items: readonly MomentPage[];
  readonly nextCursor: string | null;
  /**
   * The thread's newest moment with its figure, or null when it has none. It does not depend on the cursor: every page
   * of the same thread carries the same value, so a client can read it from any page.
   */
  readonly latest: MomentFigure | null;
}

export interface MomentPageOptions {
  readonly limit?: number | undefined;
  readonly cursor?: string | null | undefined;
}

export interface MomentService {
  /** Records focus. It generates no decision and never rewrites the moment. */
  focus(ownerId: string, sessionId: string, momentId: string): Promise<void>;
  /** Records the pin, then creates the figure's review item. Idempotent per moment. */
  pin(
    ownerId: string,
    sessionId: string,
    momentId: string,
    name: string | undefined,
  ): Promise<void>;
  list(ownerId: string, threadId: string, options?: MomentPageOptions): Promise<MomentList>;
}

export interface MomentServiceDeps {
  readonly moments: MomentReader;
  readonly pages: MomentPageReader;
  readonly events: SessionEventStore;
  readonly sessions: SessionService;
  readonly threads: ThreadService;
  readonly review: ReviewService;
  readonly clock: Clock;
}

async function requireMoment(
  deps: MomentServiceDeps,
  ownerId: string,
  sessionId: string,
  momentId: string,
): Promise<MomentRef> {
  const moment = await deps.moments.findById(ownerId, momentId);
  if (moment === undefined || moment.sessionId !== sessionId) throw notFound("moment");
  return moment;
}

export function createMomentService(deps: MomentServiceDeps): MomentService {
  return {
    focus: async (ownerId, sessionId, momentId) => {
      await deps.sessions.requireOwned(ownerId, sessionId);
      await requireMoment(deps, ownerId, sessionId, momentId);
      await deps.events.record({ sessionId, type: MOMENT_FOCUS_EVENT, payload: { momentId } });
    },
    pin: async (ownerId, sessionId, momentId, name) => {
      await deps.sessions.requireOwned(ownerId, sessionId);
      const moment = await requireMoment(deps, ownerId, sessionId, momentId);
      const pin = pinMoment(moment, name, deps.clock.now());
      await deps.events.record({
        sessionId,
        type: MOMENT_PIN_EVENT,
        payload: { momentId, pinnedName: pin.name },
      });
      await deps.review.createForPin(ownerId, moment.threadId, momentId);
    },
    list: async (ownerId, threadId, options = {}) => {
      const request = pageRequestOf(options, MOMENT_PAGE_DEFAULT, MOMENT_PAGE_MAX);
      await deps.threads.require(ownerId, threadId);
      const page = await deps.pages.listPage(ownerId, threadId, request);
      const latest = await deps.pages.latest(ownerId, threadId);
      return { items: page.items, nextCursor: page.nextCursor, latest };
    },
  };
}
