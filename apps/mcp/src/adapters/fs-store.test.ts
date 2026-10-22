import { mkdtemp, readFile, writeFile, mkdir, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createProject } from "../domain/project.js";
import type { FigureVersion } from "../domain/types.js";
import { StoreError } from "../ports/store.js";
import { readJson, writeAtomic } from "./atomic.js";
import { withFileLock } from "./file-lock.js";
import { createFsStore } from "./fs-store.js";

const AT = "2026-01-01T00:00:00.000Z";
const home = () => mkdtemp(join(tmpdir(), "aporia-store-"));

const version: FigureVersion = {
  figure: 1,
  version: 1,
  title: "T",
  spec: { a: 1 },
  createdAt: AT,
  revealed: false,
  trail: [],
  readouts: [],
  added: [],
  display: "inline",
};

describe("fs store", () => {
  it("saves projects, README and figure versions", async () => {
    const dir = await home();
    const store = createFsStore(dir);
    await store.transact("ohm", async (tx) => {
      expect(await tx.load()).toBeUndefined();
      await tx.save(
        createProject({ slug: "ohm", goal: "Ohm's law", mode: "learn", locale: "en" }, AT),
      );
      await tx.saveFigure(version);
      expect(await tx.loadFigure(1, 1)).toEqual(version);
    });
    expect((await store.load("ohm"))?.goal).toBe("Ohm's law");
    expect(await store.loadFigure("ohm", 1, 1)).toEqual(version);
    expect(await store.loadFigure("ohm", 1, 2)).toBeUndefined();
    expect(await readFile(join(dir, "projects/ohm/README.md"), "utf8")).toContain("# Ohm's law");
    expect(await store.slugs()).toEqual(["ohm"]);
    expect((await store.loadAll()).map((p) => p.slug)).toEqual(["ohm"]);
  });

  it("rejects unsafe slugs and corrupt files", async () => {
    const dir = await home();
    const store = createFsStore(dir);
    await expect(store.load("../x")).rejects.toThrow(StoreError);
    await mkdir(join(dir, "projects/bad"), { recursive: true });
    await writeFile(join(dir, "projects/bad/project.json"), "{}");
    await expect(store.load("bad")).rejects.toThrow(/is not valid/);
  });

  it("serialises concurrent transactions on one project", async () => {
    const store = createFsStore(await home());
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3].map((n) =>
        store.transact("p", async () => {
          order.push(n);
          await new Promise((r) => setTimeout(r, 5));
          order.push(n);
        }),
      ),
    );
    expect([0, 2, 4].map((i) => order[i] === order[i + 1])).toEqual([true, true, true]);
  });
});

describe("atomic and lock", () => {
  it("reads missing files as undefined", async () => {
    const dir = await home();
    expect(await readJson(join(dir, "none.json"))).toBeUndefined();
    await writeAtomic(join(dir, "a/b.json"), "[1]");
    expect(await readJson(join(dir, "a/b.json"))).toEqual([1]);
  });

  it("removes stale lock files and times out on live ones", async () => {
    const dir = await home();
    const lock = join(dir, ".lock");
    await writeFile(lock, "999");
    const old = new Date(Date.now() - 60_000);
    await utimes(lock, old, old);
    expect(await withFileLock(lock, () => Promise.resolve(7))).toBe(7);
    await writeFile(lock, "999");
    await expect(withFileLock(lock, () => Promise.resolve(1), { timeoutMs: 60 })).rejects.toThrow(
      /locked by another process/,
    );
  });
});
