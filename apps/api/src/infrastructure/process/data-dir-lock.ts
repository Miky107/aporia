import { randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Exclusive ownership of an APORIA_DATA_DIR. PGlite does not lock its directory (issue #1106), so two sidecars on one
 * directory would both write the same files. The lock is a JSON record `{ pid, nonce }` that is linked into place with
 * link(2): the link fails if the name exists, and the file is complete before it becomes visible.
 *
 * A lock whose pid is no longer alive is stale and is taken over. Two starts racing on the same stale lock can both
 * take it; the desktop app starts one sidecar per profile, so this window is accepted and documented, not closed.
 */
export const DATA_DIR_LOCK_FILE = "aporia.lock";

export class DataDirLockedError extends Error {
  readonly dir: string;
  readonly ownerPid: number | undefined;

  constructor(dir: string, ownerPid: number | undefined) {
    super(
      ownerPid === undefined
        ? "data directory is locked by another Aporia process"
        : `data directory is locked by another Aporia process (pid ${String(ownerPid)})`,
    );
    this.name = "DataDirLockedError";
    this.dir = dir;
    this.ownerPid = ownerPid;
  }
}

export interface DataDirLock {
  readonly path: string;
  /** Removes the lock file when it still belongs to this holder. Safe to call more than once. */
  release(): void;
}

interface LockRecord {
  readonly pid: number;
  readonly nonce: string;
}

function isLockRecord(value: unknown): value is LockRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<Record<keyof LockRecord, unknown>>;
  return typeof record.pid === "number" && typeof record.nonce === "string";
}

function readRecord(path: string): LockRecord | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
  return isLockRecord(parsed) ? parsed : undefined;
}

/** True when the pid names a live process. EPERM means it exists but belongs to another user, so it still counts. */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** Writes the record to a staging file, then links it to the lock name. False when the lock name already exists. */
function claim(path: string, record: LockRecord): boolean {
  const staging = `${path}.${record.nonce}.tmp`;
  writeFileSync(staging, JSON.stringify(record), { flag: "wx" });
  try {
    linkSync(staging, path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  } finally {
    rmSync(staging, { force: true });
  }
}

function holderOf(path: string, record: LockRecord): DataDirLock {
  let released = false;
  return {
    path,
    release: () => {
      if (released) return;
      released = true;
      if (readRecord(path)?.nonce === record.nonce) rmSync(path, { force: true });
    },
  };
}

/**
 * Takes the data-dir lock, creating the directory if needed. Throws DataDirLockedError when a live process holds it.
 * A stale lock (dead pid, or an unreadable record) is removed and taken once.
 */
export function acquireDataDirLock(dir: string): DataDirLock {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, DATA_DIR_LOCK_FILE);
  const record: LockRecord = { pid: process.pid, nonce: randomUUID() };
  if (claim(path, record)) return holderOf(path, record);

  const current = readRecord(path);
  if (current !== undefined && isAlive(current.pid)) throw new DataDirLockedError(dir, current.pid);
  rmSync(path, { force: true });
  if (!claim(path, record)) throw new DataDirLockedError(dir, readRecord(path)?.pid);
  return holderOf(path, record);
}
