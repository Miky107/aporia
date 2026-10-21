import { describe, expect, it } from "vitest";
import type { NewStoredCurriculum } from "../../ports/curriculum.js";
import { createMemoryCoverageReader, createMemoryCurriculumStore } from "./curriculum-store.js";
import { createMemoryTables } from "./tables.js";

const OWNER = "owner-1";
const OTHER = "owner-2";
const THREAD = "thread-1";
const OTHER_THREAD = "thread-2";

const COMPILED = {
  concepts: [{ key: "limits", title: "Limits", summary: "What a limit is", sectionIds: ["s1"] }],
  prerequisites: [],
  path: ["limits"],
  representations: [],
  repairs: [],
};

/** A version input for one thread. Each hash is distinct unless the test reuses it on purpose. */
function input(threadId: string, hash: string): NewStoredCurriculum {
  return { threadId, inputHash: hash.padEnd(64, "0"), jobId: null, draft: {}, compiled: COMPILED };
}

function newStore() {
  let n = 0;
  return createMemoryCurriculumStore({
    clock: { now: () => new Date("2026-10-20T10:00:00.000Z") },
    ids: { next: () => `version-${String(++n)}` },
  });
}

describe("memory curriculum store: versions", () => {
  it("numbers versions densely per thread", async () => {
    const store = newStore();
    const first = await store.insertVersion(OWNER, input(THREAD, "a"));
    const second = await store.insertVersion(OWNER, input(THREAD, "b"));
    const otherThread = await store.insertVersion(OWNER, input(OTHER_THREAD, "c"));
    expect([first.version.version, second.version.version, otherThread.version.version]).toEqual([
      1, 2, 1,
    ]);
    expect(first.created).toBe(true);
    expect(second.created).toBe(true);
    expect(otherThread.created).toBe(true);
  });

  it("returns the stored version with created = false when the input hash repeats", async () => {
    const store = newStore();
    const first = await store.insertVersion(OWNER, input(THREAD, "a"));
    const again = await store.insertVersion(OWNER, input(THREAD, "a"));
    expect(again.created).toBe(false);
    expect(again.version.id).toBe(first.version.id);
    expect(again.version.version).toBe(1);
    await expect(store.getVersion(OWNER, THREAD, 2)).resolves.toBeNull();
  });

  it("reads the latest version and the version with a given number", async () => {
    const store = newStore();
    await store.insertVersion(OWNER, input(THREAD, "a"));
    await store.insertVersion(OWNER, input(THREAD, "b"));
    await expect(store.latest(OWNER, THREAD)).resolves.toMatchObject({
      version: 2,
      inputHash: "b".padEnd(64, "0"),
    });
    await expect(store.getVersion(OWNER, THREAD, 1)).resolves.toMatchObject({
      version: 1,
      inputHash: "a".padEnd(64, "0"),
    });
  });

  it("answers null for a version number out of range and for a thread with no versions", async () => {
    const store = newStore();
    await store.insertVersion(OWNER, input(THREAD, "a"));
    await expect(store.getVersion(OWNER, THREAD, 0)).resolves.toBeNull();
    await expect(store.getVersion(OWNER, THREAD, 9)).resolves.toBeNull();
    await expect(store.latest(OWNER, OTHER_THREAD)).resolves.toBeNull();
  });
});

describe("memory curriculum store: scoping", () => {
  it("keeps one owner's versions away from another owner on the same thread id", async () => {
    const store = newStore();
    await store.insertVersion(OWNER, input(THREAD, "a"));
    await expect(store.latest(OTHER, THREAD)).resolves.toBeNull();
    await expect(store.getVersion(OTHER, THREAD, 1)).resolves.toBeNull();
    const foreign = await store.insertVersion(OTHER, input(THREAD, "a"));
    expect(foreign.created).toBe(true);
    expect(foreign.version.version).toBe(1);
  });

  it("drops only the erased owner's versions", async () => {
    const store = newStore();
    await store.insertVersion(OWNER, input(THREAD, "a"));
    await store.insertVersion(OTHER, input(THREAD, "a"));
    store.eraseOwner(OWNER);
    await expect(store.latest(OWNER, THREAD)).resolves.toBeNull();
    await expect(store.latest(OTHER, THREAD)).resolves.toMatchObject({ version: 1 });
  });
});

describe("memory coverage reader", () => {
  it("answers an empty ledger, because memory mode does not project marks", async () => {
    await expect(
      createMemoryCoverageReader(createMemoryTables()).listForThread(OWNER, THREAD),
    ).resolves.toEqual([]);
  });
});
