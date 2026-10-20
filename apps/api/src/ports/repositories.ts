import type { Consent } from "@aporia/core/generated";
import type { MomentPin } from "../domain/moment/pin.js";
import type { MomentRef } from "../domain/moment/moment.js";
import type { Session } from "../domain/session/session.js";
import type { StoredTurn } from "../domain/turn/turn.js";
import type { Thread } from "../domain/thread/thread.js";

/** Every read and write is scoped to the owner: a foreign id behaves exactly like a missing one. */
export interface ThreadRepository {
  /** Persists a new thread. The store assigns `id` (db-generated uuid in the db adapter). */
  create(input: { readonly ownerId: string; readonly goal: string; readonly lang: string }): Promise<Thread>;
  findById(ownerId: string, threadId: string): Promise<Thread | undefined>;
  listByOwner(ownerId: string): Promise<readonly Thread[]>;
  /** Archives the thread (hides it; data stays until the erasure job runs). */
  archive(ownerId: string, threadId: string): Promise<void>;
}

export interface SessionRepository {
  /** Opens a session on an owned thread. The store assigns `id`. */
  start(ownerId: string, threadId: string): Promise<Session>;
  findById(ownerId: string, sessionId: string): Promise<Session | undefined>;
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

export interface ConsentReader {
  listActive(ownerId: string): Promise<readonly Consent[]>;
}
