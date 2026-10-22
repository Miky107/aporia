// Keeps an open figure live (decision 003): while the view is visible it reads the figure's state back every 1.5 s, at
// once when the view regains focus or becomes visible, and every 5 s after two minutes without a change. It stops while
// hidden (a host may suspend a hidden frame anyway) and for good on teardown. What a read changes is the shell's business.
import type { Timers } from "../../shared/debounce.js";

/** Pause between reads while the figure is changing, and once it has been quiet for `QUIET_MS`. */
export const FAST_MS = 1500;
export const SLOW_MS = 5000;
export const QUIET_MS = 120_000;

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
  private lastChange: number;

  constructor(private readonly o: PollOptions) {
    this.lastChange = o.now();
  }

  /** Starts (or keeps) polling; a fresh figure counts as a change, so reads start fast. */
  start(): void {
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
    const changed = await this.o.read().catch(() => false);
    this.reading = false;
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
