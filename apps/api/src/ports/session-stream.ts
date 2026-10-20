import type { SessionEvent } from "@aporia/core/generated";

/** What a stream subscriber receives: a stamped event, or a sign of life with the last delivered `seq`. */
export type StreamItem =
  | { readonly kind: "event"; readonly event: SessionEvent }
  | { readonly kind: "idle"; readonly lastSeq: number };

export interface SubscribeOptions {
  readonly signal: AbortSignal;
  /** Milliseconds without events before an `idle` item is produced (the heartbeat). */
  readonly idleMs: number;
}

/** Receives the events the tutor stamped. Synchronous and O(1): it never blocks the turn. */
export interface SessionPublisher {
  publish(sessionId: string, event: SessionEvent): void;
}

/** Reads a session as an ordered, lossless sequence: replay after `afterSeq`, then live, in one pull loop. */
export interface SessionStreams {
  subscribe(sessionId: string, afterSeq: number, options: SubscribeOptions): AsyncIterable<StreamItem>;
}
