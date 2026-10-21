import { EMPTY_THREAD } from "./threadData";
import type { KeyValueStorage } from "./threadPersistence";
import { clearCurrentThread, readDocument } from "./threadPersistence";
import { applyDocument, saveThread } from "./threadRecovery";
import type { RecoveryDeps, ResumePoint } from "./threadRecovery";

/** The server's identity of a thread, which is all a switch needs when this device has no copy of it. */
export interface ThreadRef {
  readonly threadId: string;
  readonly title: string;
}

/**
 * Opens another thread. The thread being left is saved first. The target loads from its saved
 * document; a thread this device has never stored opens blank under its server title.
 * Returns where to resume its stream, or null when it has no open session.
 */
export function switchThread(
  storage: KeyValueStorage,
  deps: RecoveryDeps,
  target: ThreadRef,
  resolveUrl: (streamUrl: string) => string,
): ResumePoint | null {
  saveThread(storage, deps);
  const document = readDocument(storage, target.threadId);
  const point =
    document === null ? resetTo(deps, target) : applyDocument(document, deps, resolveUrl);
  saveThread(storage, deps);
  return point;
}

/**
 * Leaves the current thread for a blank one. The thread being left is saved first, so a pending
 * save cannot later mark it as current again. Saved documents stay; nothing is current until a message is sent.
 */
export function startNewThread(
  storage: KeyValueStorage & Pick<Storage, "removeItem">,
  deps: RecoveryDeps,
): void {
  saveThread(storage, deps);
  clearCurrentThread(storage);
  resetTo(deps, null);
}

function resetTo(deps: RecoveryDeps, target: ThreadRef | null): null {
  deps.thread.getState().restore({ ...EMPTY_THREAD, title: target?.title ?? "" });
  deps.conversation.getState().restore({
    threadId: target?.threadId ?? null,
    sessionId: null,
    streamUrl: null,
    clientSeq: 0,
  });
  return null;
}
