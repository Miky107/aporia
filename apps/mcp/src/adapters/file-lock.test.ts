import { mkdtemp, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withFileLock } from "./file-lock.js";

const lockPath = async () => join(await mkdtemp(join(tmpdir(), "aporia-lock-")), ".lock");
const exists = (path: string) =>
  stat(path).then(
    () => true,
    () => false,
  );

describe("withFileLock", () => {
  it("runs the work, returns its value and releases the lock", async () => {
    const path = await lockPath();
    expect(await withFileLock(path, () => Promise.resolve(42))).toBe(42);
    expect(await exists(path)).toBe(false);
  });

  it("releases the lock when the work fails", async () => {
    const path = await lockPath();
    await expect(withFileLock(path, async () => Promise.reject(new Error("boom")))).rejects.toThrow(
      "boom",
    );
    expect(await exists(path)).toBe(false);
  });

  it("runs competing work on the same path one after another", async () => {
    const path = await lockPath();
    const order: string[] = [];
    const job = (name: string) =>
      withFileLock(path, async () => {
        order.push(`start ${name}`);
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push(`end ${name}`);
      });
    await Promise.all([job("a"), job("b")]);
    expect(order).toEqual(["start a", "end a", "start b", "end b"]);
  });

  it("removes a lock left by a crashed process once it is stale", async () => {
    const path = await lockPath();
    await writeFile(path, "999999");
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await utimes(path, old, old);
    expect(await withFileLock(path, () => Promise.resolve("ok"))).toBe("ok");
  });

  it("fails with a clear message when another process holds a fresh lock", async () => {
    const path = await lockPath();
    await writeFile(path, "999999");
    await expect(
      withFileLock(path, () => Promise.resolve("never"), { timeoutMs: 60 }),
    ).rejects.toThrow(/locked by another process/);
  });
});
