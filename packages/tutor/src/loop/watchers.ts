import type { TurnRun } from "./turn-run.js";

/**
 * The three ways a turn is cut short, all through the clock port so a virtual clock drives them: the soft deadline
 * (nothing said yet: the turn becomes a text turn; something said: the stream is cut after the last whole sentence), the hard abort, and the caller's own signal (barge-in or a newer turn).
 * Returns a function that cancels every timer; no timer outlives the turn.
 */
export function watchTurn(run: TurnRun, caller: AbortSignal): () => void {
  const stop = new AbortController();
  const { clock, limits } = run.deps;
  const after = (ms: number, then: () => void): void => {
    void clock.sleep(ms, stop.signal).then((r) => {
      if (r === "elapsed") then();
    });
  };
  after(limits.deadlineMs, () => {
    if (run.deltas === 0) run.abort("soft");
    else run.cutStream();
  });
  after(limits.hardAbortMs, () => {
    run.abort("hard");
  });
  const superseded = (): void => {
    run.abort("superseded");
  };
  if (caller.aborted) superseded();
  caller.addEventListener("abort", superseded, { once: true });
  return () => {
    stop.abort();
    caller.removeEventListener("abort", superseded);
  };
}
