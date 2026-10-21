import type { Utterance } from "@aporia/core/generated";
import { OWNER_ATTRIBUTE } from "../adapters/otel/consent-gated-exporter.js";
import { sessionHash, turnHash, turnTraceKey } from "../adapters/system/telemetry-keys.js";
import { DomainError, notFound } from "../domain/errors.js";
import { USER_UTTERANCE_EVENT } from "../domain/events/catalog.js";
import { toJsonRecord } from "../domain/json.js";
import { decideDuplicate } from "../domain/turn/duplicate.js";
import { createTurn, type StoredTurn } from "../domain/turn/turn.js";
import type { Tracer } from "../ports/observability.js";
import type { MomentReader, TurnRepository } from "../ports/repositories.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";
import type { SessionEventStore } from "../ports/session-events.js";
import type { SessionService } from "./session-service.js";
import type { ThreadService } from "./thread-service.js";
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
  /** Reads the turn's anchor moment (`fromMomentId`) under the caller's owner scope. */
  readonly moments: MomentReader;
  readonly events: SessionEventStore;
  readonly turnIds: IdGenerator;
  readonly clock: Clock;
  readonly sessions: SessionService;
  readonly runner: TurnRunner;
  readonly tracer: Tracer;
  /** Sets the thread's language from the learner's first accepted turn. */
  readonly threads: Pick<ThreadService, "adoptLang">;
}

function clientSeqConflict(): DomainError {
  return new DomainError("conflict", "clientSeq already used with a different body");
}

/** An ended session takes no new turns. A retry of a turn accepted before the end still replays. */
async function resolveEndedSession(turns: TurnRepository, turn: StoredTurn): Promise<TurnOutcome> {
  if ((await turns.findByClientSeq(turn.sessionId, turn.clientSeq)) === undefined) {
    throw new DomainError("conflict", "session has already ended");
  }
  return resolveDuplicate(turns, turn);
}

/** A duplicate (sessionId, clientSeq): an identical body replays, a different body conflicts. */
async function resolveDuplicate(turns: TurnRepository, turn: StoredTurn): Promise<TurnOutcome> {
  const previous = await turns.findByClientSeq(turn.sessionId, turn.clientSeq);
  if (previous === undefined || decideDuplicate(previous, turn.fingerprint) === "conflict")
    throw clientSeqConflict();
  return { status: "replayed", turnId: previous.id };
}

/** The anchor must belong to the caller and to the session's thread. A foreign or cross-thread id reads as missing. */
async function requireAnchor(
  moments: MomentReader,
  ownerId: string,
  threadId: string,
  momentId: string,
): Promise<void> {
  const moment = await moments.findById(ownerId, momentId);
  if (moment === undefined || moment.threadId !== threadId) throw notFound("moment");
}

export function createTurnService(deps: TurnServiceDeps): TurnService {
  return {
    submit: (ownerId, sessionId, utterance) => {
      // Minted before the span: the turn key anchors the span's trace (one trace per turn, ADR-027).
      const turnId = deps.turnIds.next();
      const attributes = {
        "aporia.session_hash": sessionHash(sessionId),
        "aporia.turn_hash": turnHash(turnId),
      };
      return deps.tracer.withSpan(
        "turn.submit",
        attributes,
        async (span) => {
          if (ownerId.length > 0) span.setAttribute(OWNER_ATTRIBUTE, ownerId);
          const session = await deps.sessions.requireOwned(ownerId, sessionId);
          const anchorId = utterance.fromMomentId ?? undefined;
          if (anchorId !== undefined)
            await requireAnchor(deps.moments, ownerId, session.threadId, anchorId);
          const turn = createTurn({
            id: turnId,
            sessionId,
            command: {
              clientSeq: utterance.clientSeq,
              fromMomentId: utterance.fromMomentId,
              body: utterance,
            },
            now: deps.clock.now(),
          });
          if (session.endedAt !== null) return resolveEndedSession(deps.turns, turn);
          if (!(await deps.turns.insertIfAbsent(turn))) return resolveDuplicate(deps.turns, turn);

          // The turn id is the id of the utterance event: the durable record of "this turn was asked".
          await deps.events.record({
            sessionId,
            id: turn.id,
            type: USER_UTTERANCE_EVENT,
            payload: toJsonRecord(utterance),
          });
          await deps.threads.adoptLang(ownerId, session.threadId, utterance.lang);
          deps.runner.start({
            sessionId,
            threadId: session.threadId,
            turnId: turn.id,
            utterance,
            anchorMomentId: anchorId,
            ownerId,
          });
          return { status: "accepted", turnId: turn.id };
        },
        { traceKey: turnTraceKey(sessionId, turnId) },
      );
    },
  };
}
