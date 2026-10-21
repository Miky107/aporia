import type { MomentPin } from "../domain/moment/pin.js";
import type { MomentRef } from "../domain/moment/moment.js";
import type { Session } from "../domain/session/session.js";
import type { StoredTurn } from "../domain/turn/turn.js";
import type { Thread, ThreadState } from "../domain/thread/thread.js";

/** Listing options. Without a state, archived threads are left out. */
export interface ThreadListOptions {
  readonly state?: ThreadState;
}

/** Full-text search over an owner's threads. Every word must match the title or the rolling summary. */
export interface ThreadSearchQuery {
  /** Non-blank; the service trims it before it gets here. */
  readonly query: string;
  /** Without a state, archived threads are left out, as in listings. */
  readonly state?: ThreadState | undefined;
  /** Already checked against the service bounds. */
  readonly limit: number;
}

/** Every read and write is scoped to the owner: a foreign id behaves exactly like a missing one. */
export interface ThreadRepository {
  /** Persists a new thread. The store assigns `id` (db-generated uuid in the db adapter). */
  create(input: {
    readonly ownerId: string;
    readonly goal: string;
    readonly lang: string | null;
  }): Promise<Thread>;
  findById(ownerId: string, threadId: string): Promise<Thread | undefined>;
  /** Non-archived threads by default. Archived threads are hidden from listings but stay readable by id. */
  listByOwner(ownerId: string, options?: ThreadListOptions): Promise<readonly Thread[]>;
  /** Owned threads matching the query, most recently active first. */
  search(ownerId: string, input: ThreadSearchQuery): Promise<readonly Thread[]>;
  /** Replaces the mutable fields (title, lang, state, updatedAt) of an owned thread with those of `thread`. */
  update(ownerId: string, thread: Thread): Promise<Thread>;
  /** Renames an open thread and bumps `updatedAt`. Callers reject archived threads first. */
  rename(ownerId: string, threadId: string, title: string): Promise<Thread>;
  /** Archives the thread (hides it; data stays until the erasure job runs). Idempotent. */
  archive(ownerId: string, threadId: string): Promise<Thread>;
  /** Restores an archived thread and bumps `updatedAt`. An active thread comes back unchanged. Idempotent. */
  unarchive(ownerId: string, threadId: string): Promise<Thread>;
}

export interface SessionRepository {
  /** Opens a session on an owned thread. The store assigns `id`. */
  start(ownerId: string, threadId: string): Promise<Session>;
  findById(ownerId: string, sessionId: string): Promise<Session | undefined>;
  /** Sessions of an owned thread, oldest first. */
  listByThread(ownerId: string, threadId: string): Promise<readonly Session[]>;
  /** Marks an owned, open session as ended. Callers check that it is open first. */
  end(ownerId: string, sessionId: string): Promise<Session>;
}

export interface TurnRepository {
  /** Atomically stores the turn unless (sessionId, clientSeq) already exists. Resolves true when stored. */
  insertIfAbsent(turn: StoredTurn): Promise<boolean>;
  findByClientSeq(sessionId: string, clientSeq: number): Promise<StoredTurn | undefined>;
}

/** Read side of moments. The tutor writes them through its own `MomentStore` port; the api never creates one. */
export interface MomentReader {
  findById(ownerId: string, momentId: string): Promise<MomentRef | undefined>;
  listByThread(ownerId: string, threadId: string): Promise<readonly MomentRef[]>;
}

/** Projection of pin/unpin events (interaction.moment_pins). Written by the event projector, never here. */
export interface MomentPinReader {
  listByThread(ownerId: string, threadId: string): Promise<readonly MomentPin[]>;
}
