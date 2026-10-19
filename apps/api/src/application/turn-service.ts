import { USER_UTTERANCE_EVENT } from "../domain/events/catalog.js";
import { DomainError } from "../domain/errors.js";
import { toJsonRecord } from "../domain/json.js";
import { decideDuplicate } from "../domain/turn/duplicate.js";
import { createTurn, type StoredTurn, type TurnCommand } from "../domain/turn/turn.js";
import type { Tracer } from "../ports/observability.js";
import type { Ports } from "../ports/runtime.js";
import type { Emitter } from "./emitter.js";
import type { PlaceholderTutor } from "./placeholder-tutor.js";
import type { SessionService } from "./session-service.js";
import type { ThreadService } from "./thread-service.js";

export interface TurnOutcome {
  readonly status: "accepted" | "replayed";
  readonly turnId: string;
}

export interface TurnService {
  submit(ownerId: string, sessionId: string, command: TurnCommand): Promise<TurnOutcome>;
}

export interface TurnServiceDeps {
  readonly ports: Pick<Ports, "turns" | "ids" | "clock">;
  readonly sessions: SessionService;
  readonly threads: ThreadService;
  readonly emitter: Emitter;
  readonly tutor: PlaceholderTutor;
  readonly tracer: Tracer;
}

function clientSeqConflict(): DomainError {
  return new DomainError("conflict", "clientSeq already used with a different body");
}

/** A duplicate (sessionId, clientSeq): an identical body replays, a different body conflicts. */
async function resolveDuplicate(deps: TurnServiceDeps, turn: StoredTurn): Promise<TurnOutcome> {
  const previous = await deps.ports.turns.findByClientSeq(turn.sessionId, turn.clientSeq);
  if (previous === undefined) throw clientSeqConflict();
  if (decideDuplicate(previous, turn.fingerprint) === "conflict") throw clientSeqConflict();
  return { status: "replayed", turnId: previous.id };
}

export function createTurnService(deps: TurnServiceDeps): TurnService {
  return {
    submit: (ownerId, sessionId, command) =>
      deps.tracer.withSpan("turn.submit", { sessionId }, async (span) => {
        const session = await deps.sessions.requireOwned(ownerId, sessionId);
        const thread = await deps.threads.require(ownerId, session.threadId);
        const turn = createTurn({ id: deps.ports.ids.next(), sessionId, command, now: deps.ports.clock.now() });
        span.setAttribute("turnId", turn.id);

        const stored = await deps.ports.turns.insertIfAbsent(turn);
        if (!stored) return resolveDuplicate(deps, turn);

        await deps.emitter.emit({
          sessionId,
          turnId: turn.id,
          type: USER_UTTERANCE_EVENT,
          body: toJsonRecord(command.body),
        });
        await deps.tutor.respond({
          thread,
          session,
          turnId: turn.id,
          parentMomentId: command.fromMomentId ?? null,
        });
        return { status: "accepted", turnId: turn.id };
      }),
  };
}
