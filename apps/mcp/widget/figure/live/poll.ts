// Keeps an open figure live (decision 003: one live figure, updated in place and kept live by polling): while the view is visible it reads the figure's state back every 1.5 s, at
// once when the view regains focus or becomes visible, and every 5 s after two minutes without a change. It stops while
// hidden (a host may suspend a hidden frame anyway) and for good on teardown. What a read changes is the shell's business.
import type { Timers } from "../../shared/debounce.js";

/** Pause between reads while the figure is changing, and once it has been quiet for `QUIET_MS`. */
export const FAST_MS = 1500;
export const SLOW_MS = 5000;
export const QUIET_MS = 120_000;
/** A read that takes this long was waiting on a person (a host approval prompt), not on the server: stop reading. A person answers a prompt in more than a second; a local read takes a few ms. */
export const PROMPT_MS = 1000;
/** Consecutive failed reads (a denied call, a dead host) after which polling stops for good. */
export const MAX_FAILURES = 2;

export interface PollOptions {
  readonly timers: Timers;
  readonly now: () => number;
  /** True while the view is on screen (document visible). */
  readonly visible: () => boolean;
  /** One read; resolves true when it changed what the figure shows. */
  readonly read: () => Promise<boolean>;
}

/** The pause before the next read: fast until the figure has been quiet for `QUIET_MS`. O(1). */
export const pauseAfter = (quietFor: number): number => (quietFor >= QUIET_MS ? SLOW_MS : FAST_MS);

export class LivePoll {
  private handle: unknown;
  private running = false;
  private reading = false;
  private failures = 0;
  private halted = false;
  private lastChange: number;

  constructor(private readonly o: PollOptions) {
    this.lastChange = o.now();
  }

  /** Starts (or keeps) polling; a fresh figure counts as a change, so reads start fast. */
  start(): void {
    if (this.halted) return;
    this.running = true;
    this.lastChange = this.o.now();
    this.schedule();
  }

  /** Reads now, as when the view regains focus or becomes visible. */
  nudge(): void {
    if (!this.running || !this.o.visible()) return;
    this.cancel();
    void this.tick();
  }

  /** Stops for good (teardown, an older version that never changes). */
  stop(): void {
    this.running = false;
    this.cancel();
  }

  get active(): boolean {
    return this.running;
  }

  private cancel(): void {
    if (this.handle !== undefined) this.o.timers.clear(this.handle);
    this.handle = undefined;
  }

  private schedule(): void {
    this.cancel();
    if (!this.running || !this.o.visible()) return;
    const pause = pauseAfter(this.o.now() - this.lastChange);
    this.handle = this.o.timers.set(() => {
      this.handle = undefined;
      void this.tick();
    }, pause);
  }

  private async tick(): Promise<void> {
    if (this.reading || !this.running) return;
    this.reading = true;
    const began = this.o.now();
    const result = await this.o.read().then(
      (changed) => ({ changed, failed: false }),
      () => ({ changed: false, failed: true }),
    );
    const { changed, failed } = result;
    this.reading = false;
    this.failures = failed ? this.failures + 1 : 0;
    // A host that asks for approval on every read (or denies it) would loop its prompt forever: give up instead.
    if (this.failures >= MAX_FAILURES || this.o.now() - began >= PROMPT_MS) {
      this.halted = true;
      this.running = false;
    }
    if (changed) this.lastChange = this.o.now();
    this.schedule();
  }
}

/** Nudges `poll` when the view comes back: window focus, or the document becoming visible again. Returns the unbinding. */
export function bindWake(doc: Document, poll: LivePoll): () => void {
  const wake = (): void => {
    if (doc.visibilityState === "visible") poll.nudge();
  };
  const view = doc.defaultView;
  doc.addEventListener("visibilitychange", wake);
  view?.addEventListener("focus", wake);
  return () => {
    doc.removeEventListener("visibilitychange", wake);
    view?.removeEventListener("focus", wake);
  };
}
