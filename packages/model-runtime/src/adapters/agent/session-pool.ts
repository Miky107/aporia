import type { Clock } from "../../ports/clock.js";
import { pushDigest } from "./digest.js";

/** One live agent session bound to a (thread, agent) pair. `delivered` holds the part keys the agent has read. */
export interface LiveSession {
  readonly sessionId: string;
  readonly delivered: Set<string>;
  turns: number;
  lastUsed: number;
}

export interface SessionPoolOptions {
  readonly clock: Clock;
  /** A session idle for longer than this is closed on the next access. */
  readonly idleTtlMs: number;
  /** Most live sessions across all threads; the least recently used one is closed first. */
  readonly maxLive: number;
  /** Turns after which a session is rotated. The next session starts with a digest of recent replies. */
  readonly maxTurns: number;
  /** Called once for every session that leaves the pool. */
  readonly onEvict: (session: LiveSession) => void;
}

/** Digests kept for threads without a live session, so a restarted session can recover context. */
const MAX_REMEMBERED = 256;

export const keyOf = (threadId: string, agentId: string): string =>
  JSON.stringify([threadId, agentId]);

/**
 * Live agent sessions keyed by (thread, agent). Turns for one key run one at a time: `acquire` queues callers behind
 * the previous turn. Expiry is checked lazily, so the pool owns no timers.
 */
export class SessionPool {
  private readonly live = new Map<string, LiveSession>();
  private readonly remembered = new Map<string, readonly string[]>();
  private readonly tails = new Map<string, Promise<void>>();

  constructor(private readonly options: SessionPoolOptions) {}

  /** Resolves to a release function once earlier turns for `key` have released. Never rejects. */
  acquire(key: string): Promise<() => void> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    let open: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      open = resolve;
    });
    const tail = previous.then(() => gate);
    this.tails.set(key, tail);
    return previous.then(() => () => {
      open();
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
  }

  /** The reusable session for `key`, or `undefined` when there is none or it expired or reached its turn limit. */
  take(key: string): LiveSession | undefined {
    const session = this.live.get(key);
    if (!session) return undefined;
    const idle = this.options.clock.now() - session.lastUsed > this.options.idleTtlMs;
    if (idle || session.turns >= this.options.maxTurns) {
      this.invalidate(key);
      return undefined;
    }
    return session;
  }

  /** Registers a session for `key`, closing idle and least recently used sessions to stay within `maxLive`. */
  put(key: string, sessionId: string): LiveSession {
    this.sweep();
    while (this.live.size >= this.options.maxLive && this.evictLeastRecent()) continue;
    const session: LiveSession = {
      sessionId,
      delivered: new Set(),
      turns: 0,
      lastUsed: this.options.clock.now(),
    };
    this.live.set(key, session);
    return session;
  }

  /** Records a finished turn: its parts are now delivered, and its reply joins the restart digest. */
  complete(key: string, deliveredKeys: readonly string[], reply: string): void {
    const session = this.live.get(key);
    if (session) {
      for (const k of deliveredKeys) session.delivered.add(k);
      session.turns += 1;
      session.lastUsed = this.options.clock.now();
    }
    this.remember(key, reply);
  }

  /** Closes and forgets the live session for `key`. The digest is kept. */
  invalidate(key: string): void {
    const session = this.live.get(key);
    if (!session) return;
    this.live.delete(key);
    this.options.onEvict(session);
  }

  digest(key: string): readonly string[] {
    return this.remembered.get(key) ?? [];
  }

  /** Closes every live session. */
  dispose(): void {
    for (const key of [...this.live.keys()]) this.invalidate(key);
  }

  private remember(key: string, reply: string): void {
    const next = pushDigest(this.digest(key), reply);
    this.remembered.delete(key);
    this.remembered.set(key, next);
    const oldest = this.remembered.keys().next().value;
    if (this.remembered.size > MAX_REMEMBERED && oldest !== undefined)
      this.remembered.delete(oldest);
  }

  /** A key with a running or queued turn is never swept or evicted: its session is in use. */
  private sweep(): void {
    const now = this.options.clock.now();
    for (const [key, session] of this.live) {
      if (!this.tails.has(key) && now - session.lastUsed > this.options.idleTtlMs)
        this.invalidate(key);
    }
  }

  /** Closes the least recently used idle session. Returns false when every live session is in use. */
  private evictLeastRecent(): boolean {
    let oldest: [string, LiveSession] | undefined;
    for (const entry of this.live) {
      if (this.tails.has(entry[0])) continue;
      if (oldest === undefined || entry[1].lastUsed < oldest[1].lastUsed) oldest = entry;
    }
    if (oldest === undefined) return false;
    this.invalidate(oldest[0]);
    return true;
  }
}
