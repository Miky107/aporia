import type { SessionEvent } from "../domain/events/event.js";

export type EventListener = (event: SessionEvent) => void;

export interface EventBus {
  /** Delivers synchronously to every current listener, in subscription order. */
  publish(event: SessionEvent): void;
  /** Returns an unsubscribe function. */
  subscribe(listener: EventListener): () => void;
}
