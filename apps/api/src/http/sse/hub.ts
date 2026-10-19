import { isStreamedEventType } from "../../domain/events/catalog.js";
import type { SessionEvent } from "../../domain/events/event.js";
import type { EventBus } from "../../ports/event-bus.js";
import { createRingBuffer, type RingBuffer } from "./ring-buffer.js";

export type SessionListener = (event: SessionEvent) => void;

export interface StreamHub {
  /**
   * Delivers buffered events with seq > lastEventId, then live events, until the returned function runs.
   * Replay and subscribe run in one synchronous step, so no published event falls between them.
   */
  attach(sessionId: string, lastEventId: number, listener: SessionListener): () => void;
}

export interface StreamHubOptions {
  readonly bus: EventBus;
  /** Streamed events kept per session for Last-Event-ID replay. */
  readonly capacity: number;
}

function getOrCreate<V>(map: Map<string, V>, key: string, create: () => V): V {
  const existing = map.get(key);
  if (existing !== undefined) return existing;
  const created = create();
  map.set(key, created);
  return created;
}

export function createStreamHub(options: StreamHubOptions): StreamHub {
  const buffers = new Map<string, RingBuffer<SessionEvent>>();
  const listeners = new Map<string, Set<SessionListener>>();
  const bufferFor = (sessionId: string): RingBuffer<SessionEvent> =>
    getOrCreate(buffers, sessionId, () => createRingBuffer<SessionEvent>(options.capacity));
  const listenersFor = (sessionId: string): Set<SessionListener> =>
    getOrCreate(listeners, sessionId, () => new Set<SessionListener>());

  options.bus.subscribe((event) => {
    if (!isStreamedEventType(event.type)) return;
    bufferFor(event.sessionId).push(event);
    for (const listener of [...listenersFor(event.sessionId)]) listener(event);
  });

  return {
    attach: (sessionId, lastEventId, listener) => {
      for (const event of bufferFor(sessionId).toArray()) {
        if (event.seq > lastEventId) listener(event);
      }
      listenersFor(sessionId).add(listener);
      return () => {
        listenersFor(sessionId).delete(listener);
      };
    },
  };
}
