// Cross-process lock: an exclusive lock file per project, plus an in-process queue so one process never races itself.
import { open, rm, stat } from "node:fs/promises";

export interface LockOptions {
  readonly timeoutMs?: number;
  /** A lock file older than this is from a crashed process and is removed. */
  readonly staleMs?: number;
}

const RETRY_MS = 25;
const queues = new Map<string, Promise<unknown>>();

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function removeIfStale(path: string, staleMs: number): Promise<void> {
  try {
    const info = await stat(path);
    if (Date.now() - info.mtimeMs > staleMs) await rm(path, { force: true });
  } catch {
    // Gone between the failed open and the stat: the next attempt takes it.
  }
}

async function acquire(path: string, options: LockOptions): Promise<void> {
  const deadline = Date.now() + (options.timeoutMs ?? 5000);
  for (;;) {
    try {
      const handle = await open(path, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
      return;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (Date.now() > deadline)
        throw new Error(`the project is locked by another process (${path})`);
      await removeIfStale(path, options.staleMs ?? 30_000);
      await sleep(RETRY_MS);
    }
  }
}

/** Runs `work` while holding the lock file at `path`. */
export async function withFileLock<T>(
  path: string,
  work: () => Promise<T>,
  options: LockOptions = {},
): Promise<T> {
  const previous = queues.get(path) ?? Promise.resolve();
  const run = previous
    .catch(() => undefined)
    .then(async () => {
      await acquire(path, options);
      try {
        return await work();
      } finally {
        await rm(path, { force: true });
      }
    });
  queues.set(path, run);
  try {
    return await run;
  } finally {
    if (queues.get(path) === run) queues.delete(path);
  }
}
