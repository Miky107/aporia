export interface SchedulerOptions<T, R> {
  /** Maximum simultaneous workers; at least 1. */
  readonly concurrency: number;
  /** Per-item deadline. The worker's signal aborts when it elapses. */
  readonly timeoutMs: number;
  /** Aborts every pending and running item. */
  readonly signal?: AbortSignal;
  /** Turns a worker failure or timeout into a result, so one bad case never stops the run. */
  readonly onError: (item: T, error: Error) => R;
  /** Called as each item finishes (completion order), for streaming sinks. */
  readonly onResult?: (result: R, index: number) => void | Promise<void>;
}

/**
 * Runs `worker` over `items` with bounded concurrency and a per-item timeout.
 * Results come back in input order whatever the completion order, so reports are stable.
 */
export async function runBounded<T, R>(
  items: readonly T[],
  options: SchedulerOptions<T, R>,
  worker: (item: T, signal: AbortSignal) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const lane = async (): Promise<void> => {
    while (cursor < items.length && options.signal?.aborted !== true) {
      const index = cursor;
      cursor += 1;
      const item = items[index] as T;
      const result = await runOne(item, options, worker);
      results[index] = result;
      await options.onResult?.(result, index);
    }
  };
  const lanes = Math.max(1, Math.min(options.concurrency, items.length));
  await Promise.all(Array.from({ length: lanes }, lane));
  return results;
}

async function runOne<T, R>(
  item: T,
  options: SchedulerOptions<T, R>,
  worker: (item: T, signal: AbortSignal) => Promise<R>,
): Promise<R> {
  const controller = new AbortController();
  const stop = (): void => {
    controller.abort();
  };
  options.signal?.addEventListener("abort", stop, { once: true });
  const timer = setTimeout(stop, options.timeoutMs);
  try {
    return await Promise.race([worker(item, controller.signal), aborted(controller.signal, options.timeoutMs)]);
  } catch (error) {
    return options.onError(item, error instanceof Error ? error : new Error(String(error)));
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", stop);
  }
}

function aborted(signal: AbortSignal, timeoutMs: number): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(new Error(`case timed out or was aborted (limit ${String(timeoutMs)} ms)`));
    }, { once: true });
  });
}
