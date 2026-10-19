import type { Moment } from "../domain/moment/moment.js";
import type { Session } from "../domain/session/session.js";
import type { StoredTurn } from "../domain/turn/turn.js";
import type { Thread } from "../domain/thread/thread.js";

export interface ThreadRepository {
  save(thread: Thread): Promise<void>;
  findById(id: string): Promise<Thread | undefined>;
  listByOwner(ownerId: string): Promise<readonly Thread[]>;
}

export interface SessionRepository {
  save(session: Session): Promise<void>;
  findById(id: string): Promise<Session | undefined>;
}

export interface TurnRepository {
  /** Atomically stores the turn unless (sessionId, clientSeq) already exists. Resolves true when stored. */
  insertIfAbsent(turn: StoredTurn): Promise<boolean>;
  findByClientSeq(sessionId: string, clientSeq: number): Promise<StoredTurn | undefined>;
}

export interface MomentRepository {
  /** Insert or replace by id. */
  save(moment: Moment): Promise<void>;
  findById(id: string): Promise<Moment | undefined>;
  listByThread(threadId: string): Promise<readonly Moment[]>;
}
