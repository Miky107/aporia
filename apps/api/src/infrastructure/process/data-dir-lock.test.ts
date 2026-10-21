import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acquireDataDirLock, DATA_DIR_LOCK_FILE, DataDirLockedError } from "./data-dir-lock.js";

/** A pid beyond any real pid_max: kill(pid, 0) reports ESRCH, so the holder counts as dead. */
const DEAD_PID = 2_147_483_646;

let root: string;
let dir: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aporia-lock-"));
  dir = join(root, "data");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const lockPath = (): string => join(dir, DATA_DIR_LOCK_FILE);
const readLock = (): { pid: number; nonce: string } =>
  JSON.parse(readFileSync(lockPath(), "utf8")) as { pid: number; nonce: string };

describe("acquireDataDirLock", () => {
  it("creates the directory and records this process as the holder", () => {
    const lock = acquireDataDirLock(dir);
    expect(lock.path).toBe(lockPath());
    expect(readLock()).toMatchObject({ pid: process.pid });
    lock.release();
  });

  it("leaves no staging file behind after taking the lock", () => {
    const lock = acquireDataDirLock(dir);
    expect(readdirSync(dir)).toEqual([DATA_DIR_LOCK_FILE]);
    lock.release();
  });

  it("refuses a second holder while the first is alive, and names its pid", () => {
    const first = acquireDataDirLock(dir);
    let thrown: unknown;
    try {
      acquireDataDirLock(dir);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(DataDirLockedError);
    expect(thrown).toMatchObject({ name: "DataDirLockedError", dir, ownerPid: process.pid });
    first.release();
  });

  it("takes the lock again once the holder releases it", () => {
    acquireDataDirLock(dir).release();
    const second = acquireDataDirLock(dir);
    expect(readLock()).toMatchObject({ pid: process.pid });
    second.release();
  });

  it("removes the lock file on release, and releasing twice is harmless", () => {
    const lock = acquireDataDirLock(dir);
    lock.release();
    expect(() => {
      lock.release();
    }).not.toThrow();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("does not remove a lock that another holder has taken since", () => {
    const lock = acquireDataDirLock(dir);
    writeFileSync(lockPath(), JSON.stringify({ pid: process.pid, nonce: "someone-else" }));
    lock.release();
    expect(readLock()).toMatchObject({ nonce: "someone-else" });
  });
});

describe("acquireDataDirLock on a stale or foreign record", () => {
  it("reclaims a lock whose pid is dead", () => {
    acquireDataDirLock(dir).release();
    writeFileSync(lockPath(), JSON.stringify({ pid: DEAD_PID, nonce: "gone" }));
    const lock = acquireDataDirLock(dir);
    expect(readLock()).toMatchObject({ pid: process.pid });
    lock.release();
  });

  it("reclaims a lock whose record is not valid JSON", () => {
    acquireDataDirLock(dir).release();
    writeFileSync(lockPath(), "{not json");
    const lock = acquireDataDirLock(dir);
    expect(readLock()).toMatchObject({ pid: process.pid });
    lock.release();
  });

  it("reclaims a lock whose record has the wrong shape", () => {
    acquireDataDirLock(dir).release();
    writeFileSync(lockPath(), JSON.stringify({ pid: "1" }));
    const lock = acquireDataDirLock(dir);
    expect(readLock()).toMatchObject({ pid: process.pid });
    lock.release();
  });

  it("treats a live pid it may not signal as alive (EPERM), so it refuses", () => {
    // pid 1 belongs to init or launchd: alive, and usually not signalable by this user.
    acquireDataDirLock(dir).release();
    writeFileSync(lockPath(), JSON.stringify({ pid: 1, nonce: "init" }));
    expect(() => acquireDataDirLock(dir)).toThrow(DataDirLockedError);
  });
});
