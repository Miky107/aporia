import { afterEach, describe, expect, it, vi } from "vitest";

import { SESSION_ID, THREAD_ID } from "../../test/fixtures";
import { createConversationStore } from "../session/conversation/conversationStore";
import { EMPTY_THREAD } from "./threadData";
import {
  DOCUMENT_VERSION,
  documentKey,
  readCurrentThreadId,
  readDocument,
} from "./threadPersistence";
import type { KeyValueStorage, ThreadDocument } from "./threadPersistence";
import { attachPersistence } from "./threadRecovery";
import type { RecoveryDeps } from "./threadRecovery";
import { createThreadStore } from "./threadStore";
import { startNewThread, switchThread } from "./threadSwitch";

const OTHER_ID = "7d9a2f5e-1c3b-4e8a-9f0d-2b6c4a8e1f37";
const STREAM_URL = `http://localhost:8787/v1/sessions/${SESSION_ID}/stream`;
const DELAY_MS = 250;
const proxied = (url: string): string => `proxied:${url}`;

type MemoryStorage = KeyValueStorage & Pick<Storage, "removeItem">;

function memoryStorage(): MemoryStorage {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
}

function freshDeps(): RecoveryDeps {
  return { thread: createThreadStore(), conversation: createConversationStore() };
}

/** A thread the learner had open on this device: one message, an open session, and a stored document. */
function storeDocument(storage: KeyValueStorage, threadId: string, title: string): void {
  const document: ThreadDocument = {
    version: DOCUMENT_VERSION,
    threadId,
    sessionId: SESSION_ID,
    streamUrl: STREAM_URL,
    clientSeq: 2,
    data: { ...EMPTY_THREAD, title, lastSeq: 3 },
  };
  storage.setItem(documentKey(threadId), JSON.stringify(document));
}

function openThread(deps: RecoveryDeps, threadId: string, title: string): void {
  deps.conversation.getState().setThreadId(threadId);
  deps.thread.getState().restore({ ...EMPTY_THREAD, title });
  deps.thread.getState().addLearnerMessage({ text: "hola", fromMomentId: null, role: "message" });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("switchThread", () => {
  it("saves the thread being left and opens the target from its stored document", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    storeDocument(storage, OTHER_ID, "limites");
    openThread(deps, THREAD_ID, "integrales");

    const point = switchThread(storage, deps, { threadId: OTHER_ID, title: "limites" }, proxied);

    expect(point).toEqual({ streamUrl: `proxied:${STREAM_URL}`, lastSeq: 3 });
    expect(deps.thread.getState().title).toBe("limites");
    expect(deps.conversation.getState()).toMatchObject({
      threadId: OTHER_ID,
      sessionId: SESSION_ID,
      clientSeq: 2,
    });
    expect(readDocument(storage, THREAD_ID)?.data.title).toBe("integrales");
    expect(readDocument(storage, THREAD_ID)?.data.items).toHaveLength(1);
    expect(readCurrentThreadId(storage)).toBe(OTHER_ID);
  });

  it("opens a thread this device has not stored blank, under its server title", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    openThread(deps, THREAD_ID, "integrales");

    const point = switchThread(storage, deps, { threadId: OTHER_ID, title: "limites" }, proxied);

    expect(point).toBeNull();
    expect(deps.thread.getState()).toMatchObject({ title: "limites", items: [] });
    expect(deps.conversation.getState()).toMatchObject({
      threadId: OTHER_ID,
      sessionId: null,
      streamUrl: null,
    });
    expect(readCurrentThreadId(storage)).toBe(OTHER_ID);
    expect(readDocument(storage, OTHER_ID)?.threadId).toBe(OTHER_ID);
  });
});

describe("startNewThread", () => {
  it("clears the current thread but keeps the saved ones", () => {
    const storage = memoryStorage();
    const deps = freshDeps();
    openThread(deps, THREAD_ID, "integrales");

    startNewThread(storage, deps);

    expect(readCurrentThreadId(storage)).toBeNull();
    expect(readDocument(storage, THREAD_ID)?.data.items).toHaveLength(1);
    expect(deps.conversation.getState().threadId).toBeNull();
    expect(deps.thread.getState()).toMatchObject({ title: "", items: [] });
  });

  it("does not let a save still pending from the left thread mark it as current again", () => {
    vi.useFakeTimers();
    const storage = memoryStorage();
    const deps = freshDeps();
    openThread(deps, THREAD_ID, "integrales");
    const persistence = attachPersistence(storage, deps, DELAY_MS);

    startNewThread(storage, deps);
    vi.advanceTimersByTime(DELAY_MS);

    expect(readCurrentThreadId(storage)).toBeNull();
    persistence.dispose();
  });
});
