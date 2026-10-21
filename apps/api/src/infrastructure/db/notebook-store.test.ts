import type {
  NewThreadSummary,
  NotebookEntryRecord,
  Repositories,
  ThreadSummary as DbThreadSummary,
} from "@aporia/db";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_PROJECTION, type NotebookEntry } from "../../domain/notebook/entry.js";
import type { IdGenerator } from "../../ports/runtime.js";
import { createDbNotebookStore, toDomainEntry, toEntryRecord } from "./notebook-store.js";

const LEARNER = "11111111-1111-4111-8111-111111111111";
const THREAD = "22222222-2222-4222-8222-222222222222";
const SESSION = "33333333-3333-4333-8333-333333333333";
const SOURCE = "01J00000000000000000000001";
const CLOSER = "01J00000000000000000000009";
const CREATED = new Date("2026-10-20T10:00:00.000Z");

const record: NotebookEntryRecord = {
  id: "01J00000000000000000000100",
  kind: "question",
  sourceEventId: SOURCE,
  threadId: THREAD,
  sessionId: SESSION,
  momentId: null,
  text: "¿por qué?",
  resolvedByEventId: null,
  createdAt: CREATED,
};

const entry: NotebookEntry = {
  kind: "question",
  sourceEventId: SOURCE,
  sessionId: SESSION,
  threadId: THREAD,
  createdAt: CREATED,
  momentId: null,
  text: "¿por qué?",
  closedBy: null,
};

function fakeRepos() {
  const notebook = {
    listEntries: vi.fn<(learnerId: string) => Promise<readonly NotebookEntryRecord[]>>(() =>
      Promise.resolve([]),
    ),
    getCursor: vi.fn<(learnerId: string) => Promise<string | null>>(() => Promise.resolve(null)),
    upsertEntries: vi.fn<
      (learnerId: string, entries: readonly NotebookEntryRecord[]) => Promise<void>
    >(() => Promise.resolve()),
    setCursor: vi.fn<(learnerId: string, lastEventId: string | null) => Promise<void>>(() =>
      Promise.resolve(),
    ),
    utterancesById: vi.fn<
      (learnerId: string, ids: readonly string[]) => Promise<ReadonlyMap<string, string>>
    >(() => Promise.resolve(new Map<string, string>())),
  };
  const threadSummaries = {
    getThreadSummary: vi.fn<
      (learnerId: string, threadId: string) => Promise<DbThreadSummary | null>
    >(() => Promise.resolve(null)),
    upsertThreadSummary: vi.fn<(learnerId: string, summary: NewThreadSummary) => Promise<void>>(
      () => Promise.resolve(),
    ),
  };
  return {
    repos: { notebook, threadSummaries } as unknown as Repositories,
    notebook,
    threadSummaries,
  };
}

function sequentialIds(): IdGenerator {
  let next = 0;
  return { next: () => `01J0000000000000000000F${String(next++).padStart(3, "0")}` };
}

describe("notebook row mapping", () => {
  it("reads a row whose session was erased as an empty sessionId and carries the retirement", () => {
    const mapped = toDomainEntry({ ...record, sessionId: null, resolvedByEventId: CLOSER });
    expect(mapped).toEqual({ ...entry, sessionId: "", closedBy: CLOSER });
  });

  it("writes an empty sessionId as null and refuses an entry that has no thread", () => {
    expect(toEntryRecord({ ...entry, sessionId: "" }, record.id).sessionId).toBeNull();
    expect(() => toEntryRecord({ ...entry, threadId: null }, record.id)).toThrow(/has no thread/);
  });
});

describe("createDbNotebookStore projection", () => {
  it("loads the empty projection for a learner with nothing stored", async () => {
    const { repos } = fakeRepos();
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    expect(await store.loadProjection(LEARNER)).toEqual(EMPTY_PROJECTION);
  });

  it("loads stored entries with the cursor", async () => {
    const { repos, notebook } = fakeRepos();
    notebook.listEntries.mockResolvedValueOnce([record]);
    notebook.getCursor.mockResolvedValueOnce(CLOSER);
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    expect(await store.loadProjection(LEARNER)).toEqual({ entries: [entry], cursor: CLOSER });
  });

  it("writes entries with fresh ids before the cursor", async () => {
    const { repos, notebook } = fakeRepos();
    const order: string[] = [];
    notebook.upsertEntries.mockImplementationOnce(() => {
      order.push("entries");
      return Promise.resolve();
    });
    notebook.setCursor.mockImplementationOnce(() => {
      order.push("cursor");
      return Promise.resolve();
    });
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    await store.saveProjection(LEARNER, {
      entries: [entry, { ...entry, kind: "pin", sourceEventId: CLOSER }],
      cursor: CLOSER,
    });

    expect(order).toEqual(["entries", "cursor"]);
    const [, written] = notebook.upsertEntries.mock.calls[0] ?? [];
    expect(written?.map((row) => row.id)).toEqual([
      "01J0000000000000000000F000",
      "01J0000000000000000000F001",
    ]);
    expect(notebook.setCursor).toHaveBeenCalledWith(LEARNER, CLOSER);
  });

  it("treats utterance text as already stored, so remembering it touches nothing", async () => {
    const { repos, notebook } = fakeRepos();
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    await store.rememberUtterances(LEARNER, [{ id: SOURCE, text: "hola" }]);
    expect(notebook.upsertEntries).not.toHaveBeenCalled();
  });
});

describe("createDbNotebookStore summaries", () => {
  it("maps the summary both ways between the thread-summary row and the port", async () => {
    const { repos, threadSummaries } = fakeRepos();
    const updatedAt = new Date("2026-10-20T11:00:00.000Z");
    threadSummaries.getThreadSummary.mockResolvedValueOnce({
      threadId: THREAD,
      text: "resumen",
      lang: "es",
      sourceEventIds: [SOURCE],
      lastEventId: CLOSER,
      updatedAt,
    });
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    expect(await store.loadSummary(LEARNER, THREAD)).toEqual({
      text: "resumen",
      lang: "es",
      updatedAt,
      throughEventId: CLOSER,
      eventIds: [SOURCE],
    });

    await store.saveSummary(LEARNER, THREAD, {
      text: "nuevo",
      lang: "es",
      updatedAt,
      throughEventId: CLOSER,
      eventIds: [SOURCE],
    });
    expect(threadSummaries.upsertThreadSummary).toHaveBeenCalledWith(LEARNER, {
      threadId: THREAD,
      text: "nuevo",
      lang: "es",
      sourceEventIds: [SOURCE],
      lastEventId: CLOSER,
    });
  });

  it("refuses a summary that names no event read through", async () => {
    const { repos, threadSummaries } = fakeRepos();
    const store = createDbNotebookStore({ repos, ids: sequentialIds() });
    await expect(
      store.saveSummary(LEARNER, THREAD, {
        text: "x",
        lang: "es",
        updatedAt: CREATED,
        throughEventId: null,
        eventIds: [],
      }),
    ).rejects.toThrow(/name the last event/);
    expect(threadSummaries.upsertThreadSummary).not.toHaveBeenCalled();
  });
});
