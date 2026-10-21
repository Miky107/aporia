import { useEffect, useRef } from "react";

import { getThread } from "../session/api/threads";
import type { Thread } from "../session/contracts";
import { conversationStore } from "../session/conversation/conversationStore";
import { readDocument } from "./threadPersistence";
import type { KeyValueStorage } from "./threadPersistence";
import type { ThreadRef } from "./threadSwitch";
import { useOpenThread } from "./useThreadList";

/** `/?thread=<id>`: the thread the conversation opens on; null when the link names none. */
export function threadParam(search: string = window.location.search): string | null {
  const threadId = new URLSearchParams(search).get("thread");
  return threadId === null || threadId === "" ? null : threadId;
}

/** Drops `?thread=` with replace, so a reload or going back does not reopen it over the store. */
export function clearThreadParam(): void {
  const url = new URL(window.location.href);
  url.searchParams.delete("thread");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * The switch target a link names: the saved copy when this device has one, else the server's thread.
 * Null when the id is unknown or not the learner's, so the default selection stays.
 */
export async function resolveThreadRef(
  threadId: string,
  storage: KeyValueStorage,
  load: (threadId: string) => Promise<Thread>,
): Promise<ThreadRef | null> {
  const document = readDocument(storage, threadId);
  if (document !== null) {
    return { threadId, title: document.data.title };
  }
  try {
    const thread = await load(threadId);
    return { threadId: thread.id, title: thread.title };
  } catch {
    return null;
  }
}

async function openLinkedThread(
  threadId: string,
  open: (target: ThreadRef) => void,
  load: (threadId: string) => Promise<Thread>,
): Promise<void> {
  const before = conversationStore.getState().threadId;
  const target =
    threadId === before ? null : await resolveThreadRef(threadId, window.localStorage, load);
  // A thread the learner picked meanwhile wins over the link.
  if (target !== null && conversationStore.getState().threadId === before) {
    open(target);
  }
  clearThreadParam();
}

/**
 * Opens the thread `?thread=` names once, after the saved thread is restored, through the same
 * switch as the thread list. Runs once even though effects run twice in development.
 */
export function useThreadDeepLink(load: (threadId: string) => Promise<Thread> = getThread): void {
  const open = useOpenThread();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;
    const threadId = threadParam();
    if (threadId !== null) {
      void openLinkedThread(threadId, open, load);
    }
  }, [open, load]);
}
