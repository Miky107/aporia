import { EventQueue } from "./event-queue";
import type { AgentEvent } from "./ports";

/**
 * One prompt's event stream. Exactly one terminal event (`done` or `error`) is
 * delivered; anything pushed after that is dropped.
 */
export class PromptRun {
  private readonly queue = new EventQueue<AgentEvent>();
  private settled = false;

  get isSettled(): boolean {
    return this.settled;
  }

  push(event: AgentEvent): void {
    if (!this.settled) this.queue.push(event);
  }

  finish(event: AgentEvent): void {
    if (this.settled) return;
    this.settled = true;
    this.queue.push(event);
    this.queue.close();
  }

  events(): AsyncIterable<AgentEvent> {
    return this.queue;
  }
}

export interface WatchHooks {
  /** Politely ask the agent to stop the current turn. */
  cancel(): Promise<void>;
  /** Forcefully end the transport after cancellation or timeout. */
  kill(): Promise<void>;
}

export interface WatchOptions {
  readonly signal: AbortSignal | undefined;
  readonly promptMs: number;
  readonly cancelGraceMs: number;
}

/**
 * Enforces the prompt deadline and turns an abort into a cancel request. If the
 * agent does not settle within the grace period, the run ends as `cancelled`
 * and the transport is killed. Returns a disposer that clears the timers.
 */
export function watchPrompt(run: PromptRun, options: WatchOptions, hooks: WatchHooks): () => void {
  const deadline = setTimeout(() => {
    run.finish({
      type: "error",
      code: "timeout",
      message: `Prompt timed out after ${String(options.promptMs)} ms`,
    });
    void hooks.kill();
  }, options.promptMs);

  let grace: ReturnType<typeof setTimeout> | undefined;
  const onAbort = (): void => {
    void hooks.cancel();
    grace = setTimeout(() => {
      run.finish({ type: "done", stopReason: "cancelled" });
      void hooks.kill();
    }, options.cancelGraceMs);
  };

  options.signal?.addEventListener("abort", onAbort, { once: true });
  if (options.signal?.aborted) onAbort();

  return () => {
    clearTimeout(deadline);
    clearTimeout(grace);
    options.signal?.removeEventListener("abort", onAbort);
  };
}
