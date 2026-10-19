import { MOMENT_FOCUS_EVENT, MOMENT_PIN_EVENT } from "../domain/events/catalog.js";
import { notFound } from "../domain/errors.js";
import { pinMoment } from "../domain/moment/pin.js";
import type { Moment } from "../domain/moment/moment.js";
import type { Ports } from "../ports/runtime.js";
import type { Emitter } from "./emitter.js";
import type { SessionService } from "./session-service.js";

export interface MomentService {
  /** Records focus. Generates no decision and never rewrites the moment. */
  focus(ownerId: string, sessionId: string, momentId: string): Promise<void>;
  pin(ownerId: string, sessionId: string, momentId: string, name: string | undefined): Promise<void>;
}

export interface MomentServiceDeps {
  readonly ports: Pick<Ports, "moments">;
  readonly sessions: SessionService;
  readonly emitter: Emitter;
}

async function requireMoment(deps: MomentServiceDeps, sessionId: string, momentId: string): Promise<Moment> {
  const moment = await deps.ports.moments.findById(momentId);
  if (moment === undefined || moment.sessionId !== sessionId) throw notFound("moment");
  return moment;
}

export function createMomentService(deps: MomentServiceDeps): MomentService {
  return {
    focus: async (ownerId, sessionId, momentId) => {
      await deps.sessions.requireOwned(ownerId, sessionId);
      const moment = await requireMoment(deps, sessionId, momentId);
      await deps.emitter.emit({
        sessionId,
        turnId: moment.turnId,
        type: MOMENT_FOCUS_EVENT,
        body: { momentId },
      });
    },
    pin: async (ownerId, sessionId, momentId, name) => {
      await deps.sessions.requireOwned(ownerId, sessionId);
      const pinned = pinMoment(await requireMoment(deps, sessionId, momentId), name);
      await deps.ports.moments.save(pinned);
      await deps.emitter.emit({
        sessionId,
        turnId: pinned.turnId,
        type: MOMENT_PIN_EVENT,
        body: { momentId, pinnedName: pinned.pinnedName },
      });
    },
  };
}
