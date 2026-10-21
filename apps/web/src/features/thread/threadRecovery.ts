import type { ConversationStore } from "../session/conversation/conversationStore";
import { snapshotOf } from "../session/conversation/conversationStore";
import type { ThreadStore } from "./threadStore";
import { threadDataOf } from "./threadStore";
import {
  DOCUMENT_VERSION,
  readCurrentThreadId,
  readDocument,
  writeDocument,
} from "./threadPersistence";
import type { KeyValueStorage, ThreadDocument } from "./threadPersistence";

export const PERSIST_DELAY_MS = 250;

export interface RecoveryDeps {
  readonly thread: ThreadStore;
  readonly conversation: ConversationStore;
}

/** Where to reconnect after a reload: the resolved stream url and the resume cursor. */
export interface ResumePoint {
  readonly streamUrl: string;
  readonly lastSeq: number | null;
}

export interface Persistence {
  /** Writes any pending change now; used when the page is hidden. */
  readonly flush: () => void;
  /** Stops listening and writes any pending change. */
  readonly dispose: () => void;
}

/**
 * Loads the thread that was current at the last visit into both stores.
 * Returns where to resume the stream, or null when there is no thread or no open session.
 */
export function restoreThread(
  storage: KeyValueStorage,
  deps: RecoveryDeps,
  resolveUrl: (streamUrl: string) => string,
): ResumePoint | null {
  const threadId = readCurrentThreadId(storage);
  const document = threadId === null ? null : readDocument(storage, threadId);
  return document === null ? null : applyDocument(document, deps, resolveUrl);
}

/** Loads one stored document into both stores. Returns where to resume its stream, or null when it has no open session. */
export function applyDocument(
  document: ThreadDocument,
  deps: RecoveryDeps,
  resolveUrl: (streamUrl: string) => string,
): ResumePoint | null {
  deps.thread.getState().restore(document.data);
  deps.conversation.getState().restore({
    threadId: document.threadId,
    sessionId: document.sessionId,
    streamUrl: document.streamUrl,
    clientSeq: document.clientSeq,
  });
  if (document.streamUrl === null || document.sessionId === null) {
    return null;
  }
  return { streamUrl: resolveUrl(document.streamUrl), lastSeq: document.data.lastSeq };
}

/** After a failed reconnect the old session is gone; the next turn opens a new one on the same thread. */
export function dropStaleSession(conversation: ConversationStore): void {
  conversation
    .getState()
    .restore({ ...snapshotOf(conversation.getState()), sessionId: null, streamUrl: null });
}

/** Saves the thread once changes settle. The caller flushes on page hide and disposes on unmount. */
export function attachPersistence(
  storage: KeyValueStorage,
  deps: RecoveryDeps,
  delayMs: number = PERSIST_DELAY_MS,
): Persistence {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = (): void => {
    clearTimeout(timer);
    timer = undefined;
    saveThread(storage, deps);
  };
  const schedule = (): void => {
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  };
  const unsubscribeThread = deps.thread.subscribe(schedule);
  const unsubscribeConversation = deps.conversation.subscribe(schedule);
  return {
    flush,
    dispose: () => {
      unsubscribeThread();
      unsubscribeConversation();
      flush();
    },
  };
}

/** Writes the current thread now. Writes nothing until the conversation has a thread id. */
export function saveThread(storage: KeyValueStorage, deps: RecoveryDeps): void {
  const ids = snapshotOf(deps.conversation.getState());
  if (ids.threadId === null) {
    return;
  }
  writeDocument(storage, {
    version: DOCUMENT_VERSION,
    threadId: ids.threadId,
    sessionId: ids.sessionId,
    streamUrl: ids.streamUrl,
    clientSeq: ids.clientSeq,
    data: threadDataOf(deps.thread.getState()),
  });
}
