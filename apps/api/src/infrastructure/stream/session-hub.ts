import type { SessionEvent } from "@aporia/core/generated";
import type { SessionPublisher, SessionStreams, StreamItem, SubscribeOptions } from "../../ports/session-stream.js";
import type { SessionEventStore } from "../../ports/session-events.js";
import { createEventRing, type EventRing } from "./event-ring.js";

export interface SessionHubOptions {
  /** Keyset source for replay beyond the ring (restart, long disconnect). */
  readonly events: Pick<SessionEventStore, "after">;
  /** Recent events kept per session so live delivery never touches storage. */
  readonly ringCapacity: number;
  /** Events fetched per storage read. */
  readonly pageSize: number;
  /** Sessions whose ring is kept; the oldest idle ones are dropped first (replay then reads storage). */
  readonly maxChannels?: number;
}

interface Channel {
  readonly ring: EventRing;
  readonly waiters: Set<() => void>;
  version: number;
}

const DEFAULT_MAX_CHANNELS = 10_000;

/** Map iteration order is insertion order, so the first idle entries are the oldest. */
function evictIdle(channels: Map<string, Channel>, max: number, keep: string): void {
  for (const [id, channel] of channels) {
    if (channels.size <= max) return;
    if (id !== keep && channel.waiters.size === 0) channels.delete(id);
  }
}

export type SessionHub = SessionPublisher & SessionStreams;

/** Resolves on the next wake-up, on abort, or after `idleMs`. Returns whether the wait ended by timeout. */
function waitForWake(channel: Channel, options: SubscribeOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const finish = (idle: boolean): void => {
      clearTimeout(timer);
      channel.waiters.delete(wake);
      options.signal.removeEventListener("abort", onAbort);
      resolve(idle);
    };
    const wake = (): void => { finish(false); };
    const onAbort = (): void => { finish(false); };
    const timer = setTimeout(() => { finish(true); }, options.idleMs);
    channel.waiters.add(wake);
    options.signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * Per-session fan-out where every subscriber pulls from its own cursor: a slow client only delays itself, nothing is
 * dropped, and resume is the same code path as live delivery (keyset on `seq`).
 */
/** Re-reads the flag so control-flow narrowing cannot freeze it across an await. */
function isAborted(signal: AbortSignal): boolean {
  return signal.aborted;
}

export function createSessionHub(options: SessionHubOptions): SessionHub {
  const channels = new Map<string, Channel>();
  const channelOf = (sessionId: string): Channel => {
    const known = channels.get(sessionId);
    if (known !== undefined) return known;
    const fresh: Channel = { ring: createEventRing(options.ringCapacity), waiters: new Set(), version: 0 };
    channels.set(sessionId, fresh);
    evictIdle(channels, options.maxChannels ?? DEFAULT_MAX_CHANNELS, sessionId);
    return fresh;
  };

  const readPage = async (sessionId: string, cursor: number): Promise<readonly SessionEvent[]> => {
    const ring = channelOf(sessionId).ring;
    if (ring.covers(cursor)) return ring.after(cursor, options.pageSize);
    return options.events.after(sessionId, cursor, options.pageSize);
  };

  async function* subscribe(sessionId: string, afterSeq: number, subscription: SubscribeOptions): AsyncGenerator<StreamItem> {
    const channel = channelOf(sessionId);
    let cursor = afterSeq;
    while (!subscription.signal.aborted) {
      const seen = channel.version;
      const page = await readPage(sessionId, cursor);
      for (const event of page) {
        cursor = event.data.seq;
        yield { kind: "event", event };
      }
      if (page.length > 0 || channel.version !== seen) continue;
      const idle = await waitForWake(channel, subscription);
      if (idle && !isAborted(subscription.signal)) yield { kind: "idle", lastSeq: cursor };
    }
  }

  return {
    publish: (sessionId, event) => {
      const channel = channelOf(sessionId);
      channel.ring.push(event);
      channel.version += 1;
      for (const wake of [...channel.waiters]) wake();
    },
    subscribe,
  };
}
