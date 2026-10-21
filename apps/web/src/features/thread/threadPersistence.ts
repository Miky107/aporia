import { z } from "zod";

import type { ThreadData } from "./threadTypes";

/** Bump when the persisted shape changes; older documents are ignored rather than migrated. */
export const DOCUMENT_VERSION = 1;
const CURRENT_KEY = "aporia.currentThread";

/** The subset of the Web Storage API the persistence needs; tests pass an in-memory object. */
export type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

export interface ThreadDocument {
  readonly version: typeof DOCUMENT_VERSION;
  readonly threadId: string;
  readonly sessionId: string | null;
  /** Raw stream URL from the session response; resolved again on reconnect. */
  readonly streamUrl: string | null;
  readonly clientSeq: number;
  readonly data: ThreadData;
}

const documentSchema = z.object({
  version: z.literal(DOCUMENT_VERSION),
  threadId: z.string().min(1),
  sessionId: z.string().nullable(),
  streamUrl: z.string().nullable(),
  clientSeq: z.int().min(0),
  data: z.object({
    title: z.string(),
    items: z.array(z.looseObject({ kind: z.enum(["learner", "tutor"]) })),
    figures: z.record(z.string(), z.looseObject({})),
    figureOrder: z.array(z.string()),
    lastSeq: z.int().min(0).nullable(),
  }),
});

export function documentKey(threadId: string): string {
  return `aporia.thread.${threadId}`;
}

/** Writes the document and marks its thread as the current one. Storage failures keep the thread in memory only. */
export function writeDocument(storage: KeyValueStorage, document: ThreadDocument): void {
  try {
    storage.setItem(documentKey(document.threadId), JSON.stringify(document));
    storage.setItem(CURRENT_KEY, document.threadId);
  } catch {
    // Quota or private mode: the thread still works, it just does not survive a reload.
  }
}

/** Returns the stored document, or null when it is missing, unreadable or from another version. */
export function readDocument(storage: KeyValueStorage, threadId: string): ThreadDocument | null {
  const raw = storage.getItem(documentKey(threadId));
  if (raw === null) {
    return null;
  }
  try {
    const parsed = documentSchema.safeParse(JSON.parse(raw));
    // The schema checks the envelope and the item/figure kinds; the loose inner objects
    // are trusted because only this module writes them, and the version gate guards drift.
    return parsed.success ? (parsed.data as unknown as ThreadDocument) : null;
  } catch {
    return null;
  }
}

export function readCurrentThreadId(storage: KeyValueStorage): string | null {
  return storage.getItem(CURRENT_KEY);
}

/** Forgets the current thread so the next load starts blank; saved documents stay. */
export function clearCurrentThread(storage: Pick<Storage, "removeItem">): void {
  try {
    storage.removeItem(CURRENT_KEY);
  } catch {
    // Same as writeDocument: a storage failure only means the blank state is not remembered.
  }
}

/** Removes every saved thread and the current pointer, so a shared browser keeps nothing after sign-out. */
export function clearAllThreads(storage: Pick<Storage, "key" | "length" | "removeItem">): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key !== null && (key === CURRENT_KEY || key.startsWith(documentKey("")))) keys.push(key);
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage may be unavailable; there is then nothing persisted to remove.
  }
}
