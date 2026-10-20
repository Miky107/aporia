import type { TurnRepository } from "../../ports/repositories.js";
import type { StoredTurn } from "../../domain/turn/turn.js";

/** Turns are idempotency records of the current process; the durable record is the `user.utterance` event. */
export function createTurnRepository(): TurnRepository {
  const turns = new Map<string, StoredTurn>();
  const keyOf = (sessionId: string, clientSeq: number): string => `${sessionId}:${String(clientSeq)}`;
  return {
    insertIfAbsent: (turn) => {
      const key = keyOf(turn.sessionId, turn.clientSeq);
      if (turns.has(key)) return Promise.resolve(false);
      turns.set(key, turn);
      return Promise.resolve(true);
    },
    findByClientSeq: (sessionId, clientSeq) => Promise.resolve(turns.get(keyOf(sessionId, clientSeq))),
  };
}
