import type { Utterance } from "@aporia/core/generated";
import { DomainError } from "../domain/errors.js";
import { USER_UTTERANCE_EVENT } from "../domain/events/catalog.js";
import { toJsonRecord } from "../domain/json.js";
import { decideDuplicate } from "../domain/turn/duplicate.js";
import { createTurn, type StoredTurn } from "../domain/turn/turn.js";
import type { Tracer } from "../ports/observability.js";
import type { TurnRepository } from "../ports/repositories.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { SessionService } from "./session-service.js";
import type { TurnRunner } from "./turn-runner.js";

export interface TurnOutcome {
  readonly status: "accepted" | "replayed";
  readonly turnId: string;
}

export interface TurnService {
  submit(ownerId: string, sessionId: string, utterance: Utterance): Promise<TurnOutcome>;
}

export interface TurnServiceDeps {
  readonly turns: TurnRepository;
  readonly events: SessionEventStore;
  readonly turnIds: IdGenerator;
  readonly clock: Clock;
  readonly sessions: SessionService;
  readonly runner: TurnRunner;
  readonly tracer: Tracer;
}

function clientSeqConflict(): DomainError {
  return new DomainError("conflict", "clientSeq already used with a different body");
}

/** A duplicate (sessionId, clientSeq): an identical body replays, a different body conflicts. */
async function resolveDuplicate(turns: TurnRepository, turn: StoredTurn): Promise<TurnOutcome> {
  const previous = await turns.findByClientSeq(turn.sessionId, turn.clientSeq);
  if (previous === undefined || decideDuplicate(previous, turn.fingerprint) === "conflict") throw clientSeqConflict();
  return { status: "replayed", turnId: previous.id };
}

export function createTurnService(deps: TurnServiceDeps): TurnService {
  return {
    submit: (ownerId, sessionId, utterance) =>
      deps.tracer.withSpan("turn.submit", { sessionId }, async (span) => {
        const session = await deps.sessions.requireOwned(ownerId, sessionId);
        const turn = createTurn({
          id: deps.turnIds.next(),
          sessionId,
          command: { clientSeq: utterance.clientSeq, fromMomentId: utterance.fromMomentId, body: utterance },
          now: deps.clock.now(),
        });
        span.setAttribute("turnId", turn.id);
        if (!(await deps.turns.insertIfAbsent(turn))) return resolveDuplicate(deps.turns, turn);

        // The turn id is the id of the utterance event: the durable record of "this turn was asked".
        await deps.events.record({ sessionId, id: turn.id, type: USER_UTTERANCE_EVENT, payload: toJsonRecord(utterance) });
        deps.runner.start({
          sessionId,
          threadId: session.threadId,
          turnId: turn.id,
          utterance,
          anchorMomentId: utterance.fromMomentId ?? undefined,
        });
        return { status: "accepted", turnId: turn.id };
      }),
  };
}
