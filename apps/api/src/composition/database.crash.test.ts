// Crash and two-process checks for the PGlite data dir (ADR-046, RFC-almacenamiento-local). The writer is a real child
// process, so kill -9 is a real crash. It is a process crash, not a power loss: the OS keeps what the child wrote.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DATA_DIR_LOCK_FILE, DataDirLockedError } from "../infrastructure/process/data-dir-lock.js";
import { exitOf, linesOf, spawnTsChild, stderrOf } from "../test-support/child-process.js";
import { openDatabase, type OpenedDatabase } from "./database.js";

const WRITER = new URL("../test-support/pglite-writer.ts", import.meta.url);
/** Writes the child must have acknowledged before the parent kills it. */
const KILL_AFTER = 20;
const TIMEOUT = 120_000;

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aporia-crash-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const pgliteConfig = (): { APORIA_PERSISTENCE: "pglite"; APORIA_DATA_DIR: string } => ({
  APORIA_PERSISTENCE: "pglite",
  APORIA_DATA_DIR: dir,
});

async function openOrFail(): Promise<OpenedDatabase> {
  const opened = await openDatabase(pgliteConfig());
  if (opened === undefined) throw new Error("expected a PGlite database");
  return opened;
}

describe("PGlite after a crash", () => {
  it(
    "keeps every write the child acknowledged, and reopens without a migration failure",
    async () => {
      const child = spawnTsChild(WRITER, [dir]);
      const stderr = stderrOf(child);
      const acknowledged: string[] = [];
      // A line is printed only after its insert committed, so every line read here is an acknowledged write.
      for await (const line of linesOf(child)) {
        acknowledged.push(line);
        if (acknowledged.length === KILL_AFTER) child.kill("SIGKILL");
      }
      await exitOf(child);
      expect(acknowledged.length, stderr()).toBeGreaterThanOrEqual(KILL_AFTER);

      const reopened = await openOrFail();
      try {
        const rows = await reopened.driver.execute("select id from interaction.threads");
        const stored = new Set(rows.map((row) => String(row.id)));
        expect(acknowledged.filter((id) => !stored.has(id))).toEqual([]);
        expect(stored.size).toBeGreaterThanOrEqual(acknowledged.length);
      } finally {
        await reopened.driver.close();
        reopened.unlock();
      }
    },
    TIMEOUT,
  );
});

describe("two processes on one data dir", () => {
  it(
    "refuses the second process while the first holds the lock, and admits it once the holder is dead",
    async () => {
      const child = spawnTsChild(WRITER, [dir]);
      const stderr = stderrOf(child);
      const lines = linesOf(child)[Symbol.asyncIterator]();
      // The child prints its first line only after its database is open and migrated, so it holds the lock now.
      const first = await lines.next();
      expect(first.done, stderr()).toBe(false);

      await expect(openDatabase(pgliteConfig())).rejects.toBeInstanceOf(DataDirLockedError);
      await expect(openDatabase(pgliteConfig())).rejects.toMatchObject({ ownerPid: child.pid });
      expect(JSON.parse(readFileSync(join(dir, DATA_DIR_LOCK_FILE), "utf8"))).toMatchObject({
        pid: child.pid,
      });

      child.kill("SIGKILL");
      await exitOf(child);
      const takeover = await openOrFail();
      await takeover.driver.close();
      takeover.unlock();
    },
    TIMEOUT,
  );
});
