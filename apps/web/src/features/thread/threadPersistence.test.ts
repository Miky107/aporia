import { beforeEach, describe, expect, it } from "vitest";

import { createdEvent, eventFor } from "../../test/events";
import { SESSION_ID, THREAD_ID } from "../../test/fixtures";
import { reduceThreadEvent } from "./reduceThreadEvent";
import {
  clearAllThreads,
  DOCUMENT_VERSION,
  documentKey,
  readCurrentThreadId,
  readDocument,
  writeDocument,
} from "./threadPersistence";
import type { KeyValueStorage, ThreadDocument } from "./threadPersistence";
import { appendLearnerMessage, EMPTY_THREAD } from "./threadData";

function memoryStorage(): KeyValueStorage & { readonly entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
  };
}

const ASKED = reduceThreadEvent(
  reduceThreadEvent(EMPTY_THREAD, eventFor("tutor.delta", { text: "Mira. ¿Qué ves?" }, 1)),
  createdEvent(2),
);

function documentOf(overrides: Partial<ThreadDocument> = {}): ThreadDocument {
  return {
    version: DOCUMENT_VERSION,
    threadId: THREAD_ID,
    sessionId: SESSION_ID,
    streamUrl: "/api/sessions/f47ac10b/stream",
    clientSeq: 2,
    data: appendLearnerMessage(ASKED, { text: "Un cuadrado", fromMomentId: null, role: "message" }),
    ...overrides,
  };
}

let storage: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  storage = memoryStorage();
});

describe("thread persistence", () => {
  it("round-trips a document and marks its thread as current", () => {
    const document = documentOf();
    writeDocument(storage, document);
    expect(readDocument(storage, THREAD_ID)).toEqual(document);
    expect(readCurrentThreadId(storage)).toBe(THREAD_ID);
  });

  it("keys each thread separately", () => {
    writeDocument(storage, documentOf());
    expect(storage.entries.has(documentKey(THREAD_ID))).toBe(true);
    expect(readDocument(storage, "other-thread")).toBeNull();
  });

  it("returns null for a document written by another version", () => {
    storage.setItem(
      documentKey(THREAD_ID),
      JSON.stringify({ ...documentOf(), version: DOCUMENT_VERSION + 1 }),
    );
    expect(readDocument(storage, THREAD_ID)).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    storage.setItem(documentKey(THREAD_ID), "{not json");
    expect(readDocument(storage, THREAD_ID)).toBeNull();
  });

  it("returns null when an item has an unknown kind", () => {
    const broken = { ...documentOf(), data: { ...documentOf().data, items: [{ kind: "moment" }] } };
    storage.setItem(documentKey(THREAD_ID), JSON.stringify(broken));
    expect(readDocument(storage, THREAD_ID)).toBeNull();
  });

  it("returns null when nothing is stored", () => {
    expect(readDocument(storage, THREAD_ID)).toBeNull();
    expect(readCurrentThreadId(storage)).toBeNull();
  });

  it("does not throw when storage rejects the write", () => {
    const full: KeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => {
      writeDocument(full, documentOf());
    }).not.toThrow();
  });
});

describe("clearAllThreads", () => {
  it("removes saved threads and the current pointer but keeps unrelated keys", () => {
    const entries = new Map([
      [documentKey("a"), "{}"],
      [documentKey("b"), "{}"],
      ["aporia.currentThread", "a"],
      ["aporia.theme", "dark"],
    ]);
    clearAllThreads({
      get length() {
        return entries.size;
      },
      key: (index) => [...entries.keys()][index] ?? null,
      removeItem: (key) => entries.delete(key),
    });
    expect([...entries.keys()]).toEqual(["aporia.theme"]);
  });
});
