import { notFound } from "../domain/errors.js";
import { MOMENT_FOCUS_EVENT, MOMENT_PIN_EVENT } from "../domain/events/catalog.js";
import type { MomentRef } from "../domain/moment/moment.js";
import { pinMoment } from "../domain/moment/pin.js";
import type { Clock } from "../ports/runtime.js";
import type { MomentReader } from "../ports/repositories.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { SessionService } from "./session-service.js";

export interface MomentService {
  /** Records focus. It generates no decision and never rewrites the moment. */
  focus(ownerId: string, sessionId: string, momentId: string): Promise<void>;
  pin(ownerId: string, sessionId: string, momentId: string, name: string | undefined): Promise<void>;
}

export interface MomentServiceDeps {
  readonly moments: MomentReader;
  readonly events: SessionEventStore;
  readonly sessions: SessionService;
  readonly clock: Clock;
}

async function requireMoment(deps: MomentServiceDeps, ownerId: string, sessionId: string, momentId: string): Promise<MomentRef> {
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
      await deps.events.record({ sessionId, type: MOMENT_PIN_EVENT, payload: { momentId, pinnedName: pin.name } });
    },
  };
}
