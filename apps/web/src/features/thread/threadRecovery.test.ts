import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_ID, THREAD_ID } from "../../test/fixtures";
import { createConversationStore } from "../session/conversation/conversationStore";
import { createThreadStore } from "./threadStore";
import { EMPTY_THREAD } from "./threadData";
import { DOCUMENT_VERSION, documentKey } from "./threadPersistence";
import type { KeyValueStorage, ThreadDocument } from "./threadPersistence";
import { attachPersistence, dropStaleSession, restoreThread } from "./threadRecovery";
import type { RecoveryDeps } from "./threadRecovery";

const STREAM_URL = `http://localhost:8787/v1/sessions/${SESSION_ID}/stream`;
const CURRENT_KEY = "aporia.currentThread";
const DELAY_MS = 250;

function memoryStorage(): KeyValueStorage & { readonly setItem: ReturnType<typeof vi.fn> } {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => {
      items.set(key, value);
    }),
  };
}

function savedDocument(storage: KeyValueStorage): ThreadDocument {
  const raw = storage.getItem(documentKey(THREAD_ID));
  if (raw === null) {
    throw new Error("no document was written");
  }
  return JSON.parse(raw) as ThreadDocument;
}

function document(overrides: Partial<ThreadDocument>): ThreadDocument {
  return {
    version: DOCUMENT_VERSION,
    threadId: THREAD_ID,
    sessionId: SESSION_ID,
    streamUrl: STREAM_URL,
    clientSeq: 4,
    data: { ...EMPTY_THREAD, title: "integrales", lastSeq: 5 },
    ...overrides,
  };
}

function seed(storage: KeyValueStorage, doc: ThreadDocument): void {
  storage.setItem(documentKey(doc.threadId), JSON.stringify(doc));
  storage.setItem(CURRENT_KEY, doc.threadId);
}

function freshDeps(): RecoveryDeps {
  return { thread: createThreadStore(), conversation: createConversationStore() };
}

const proxied = (url: string): string => `proxied:${url}`;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("restoreThread", () => {
  it("returns null and leaves the stores empty when nothing was saved", () => {
    const deps = freshDeps();
    expect(restoreThread(memoryStorage(), deps, proxied)).toBeNull();
    expect(deps.thread.getState().items).toEqual([]);
    expect(deps.conversation.getState().threadId).toBeNull();
  });

  it("restores the thread and returns the resolved stream with the saved cursor", () => {
    const storage = memoryStorage();
    seed(storage, document({}));
    const deps = freshDeps();

    expect(restoreThread(storage, deps, proxied)).toEqual({
      streamUrl: `proxied:${STREAM_URL}`,
      lastSeq: 5,
    });
    expect(deps.thread.getState()).toMatchObject({ title: "integrales", lastSeq: 5 });
    expect(deps.conversation.getState()).toMatchObject({
      threadId: THREAD_ID,
      sessionId: SESSION_ID,
      streamUrl: STREAM_URL,
      clientSeq: 4,
      status: "idle",
    });
  });

  it("keeps the thread but returns no resume point when no session was opened", () => {
    const storage = memoryStorage();
    seed(storage, document({ sessionId: null, streamUrl: null }));
    const deps = freshDeps();

    expect(restoreThread(storage, deps, proxied)).toBeNull();
    expect(deps.conversation.getState().threadId).toBe(THREAD_ID);
  });

  it("treats an unreadable document as no thread", () => {
    const storage = memoryStorage();
    storage.setItem(documentKey(THREAD_ID), "{not json");
    storage.setItem(CURRENT_KEY, THREAD_ID);
    const deps = freshDeps();

    expect(restoreThread(storage, deps, proxied)).toBeNull();
    expect(deps.conversation.getState().threadId).toBeNull();
  });

  it("restores the same thread after a reload", () => {
    const storage = memoryStorage();
    const before = freshDeps();
    const persistence = attachPersistence(storage, before, DELAY_MS);
    before.conversation.getState().setThreadId(THREAD_ID);
    before.thread
      .getState()
      .addLearnerMessage({ text: "integrales", fromMomentId: null, role: "message" });
    persistence.flush();

    const after = freshDeps();
    restoreThread(storage, after, proxied);
    expect(after.thread.getState().items).toEqual(before.thread.getState().items);
  });
});

describe("attachPersistence", () => {
  it("writes the thread once changes settle", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    attachPersistence(storage, deps, DELAY_MS);

    deps.conversation.getState().setThreadId(THREAD_ID);
    deps.thread
      .getState()
      .addLearnerMessage({ text: "integrales", fromMomentId: null, role: "message" });
    vi.advanceTimersByTime(DELAY_MS - 1);
    expect(storage.getItem(documentKey(THREAD_ID))).toBeNull();

    vi.advanceTimersByTime(1);
    expect(savedDocument(storage)).toMatchObject({
      threadId: THREAD_ID,
      data: { title: "integrales" },
    });
    expect(storage.getItem(CURRENT_KEY)).toBe(THREAD_ID);
  });

  it("coalesces a burst of changes into one document write", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    attachPersistence(storage, deps, DELAY_MS);
    deps.conversation.getState().setThreadId(THREAD_ID);

    for (const text of ["uno", "dos", "tres"]) {
      deps.thread.getState().addLearnerMessage({ text, fromMomentId: null, role: "message" });
    }
    vi.advanceTimersByTime(DELAY_MS);

    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(savedDocument(storage).data.items).toHaveLength(3);
  });

  it("writes nothing while the conversation has no thread", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    attachPersistence(storage, deps, DELAY_MS);

    deps.thread.getState().addLearnerMessage({ text: "hola", fromMomentId: null, role: "message" });
    vi.advanceTimersByTime(DELAY_MS);
    expect(storage.setItem).not.toHaveBeenCalled();
  });

  it("flush writes a pending change immediately", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    const persistence = attachPersistence(storage, deps, DELAY_MS);
    deps.conversation.getState().setThreadId(THREAD_ID);

    persistence.flush();
    expect(savedDocument(storage).threadId).toBe(THREAD_ID);
  });

  it("dispose writes what is pending and stops listening", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    const persistence = attachPersistence(storage, deps, DELAY_MS);
    deps.conversation.getState().setThreadId(THREAD_ID);

    persistence.dispose();
    expect(storage.setItem).toHaveBeenCalledTimes(2);

    deps.thread
      .getState()
      .addLearnerMessage({ text: "tarde", fromMomentId: null, role: "message" });
    vi.advanceTimersByTime(DELAY_MS);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
  });
});

describe("dropStaleSession", () => {
  it("clears the session and stream but keeps the thread", () => {
    const deps = freshDeps();
    deps.conversation
      .getState()
      .restore({ threadId: THREAD_ID, sessionId: SESSION_ID, streamUrl: STREAM_URL, clientSeq: 2 });

    dropStaleSession(deps.conversation);
    expect(deps.conversation.getState()).toMatchObject({
      threadId: THREAD_ID,
      sessionId: null,
      streamUrl: null,
      clientSeq: 2,
    });
  });
});
