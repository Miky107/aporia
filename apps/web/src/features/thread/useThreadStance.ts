import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";

import { patchThread } from "../notebook/api/thread-lang";
import { getThread } from "../session/api/threads";
import type { ThreadMode, ThreadModeSource } from "../session/contracts";
import { conversationStore } from "../session/conversation/conversationStore";
import { threadStore, useThreadStore } from "./threadStore";
import type { ThreadStance } from "./threadTypes";

/** A concrete stance pins it as the person's choice; `auto` hands it back to inference. */
export type StanceChoice = ThreadMode | "auto";

/** The thread fields the stance is read from; both GET and PATCH return them. */
export interface StanceSource {
  readonly mode: ThreadMode;
  readonly modeSource?: ThreadModeSource | undefined;
}

/** The two requests the stance needs; tests pass fakes, the app passes the HTTP clients. */
export interface StanceApi {
  readonly read: (threadId: string) => Promise<StanceSource>;
  readonly choose: (threadId: string, mode: StanceChoice) => Promise<StanceSource>;
}

export const httpStanceApi: StanceApi = {
  read: (threadId) => getThread(threadId),
  choose: (threadId, mode) => patchThread(threadId, { mode }),
};

/** A server without the field has made no reading the person could correct. */
export function stanceOf(thread: StanceSource): ThreadStance {
  return { mode: thread.mode, source: thread.modeSource ?? "pending" };
}

export interface ThreadStanceState {
  readonly stance: ThreadStance | null;
  readonly failed: boolean;
  readonly choose: (mode: StanceChoice) => Promise<void>;
}

/** The mode clock when a read is issued; see modeOrder.ts. */
function stampNow(): number {
  return threadStore.getState().modeVersion;
}

/** Applies a server reply only while its thread is current and no live mode event came after it was issued. */
function applyFor(threadId: string, thread: StanceSource, stamp: number): void {
  if (conversationStore.getState().threadId === threadId) {
    threadStore.getState().applyRead(stanceOf(thread), stamp);
  }
}

/**
 * The current thread's stance as the server holds it: read once per thread, then kept live by
 * thread.mode_changed (thread store) and by the reply to the person's own choice.
 */
export function useThreadStance(api: StanceApi = httpStanceApi): ThreadStanceState {
  const threadId = useStore(conversationStore, (state) => state.threadId);
  const stance = useThreadStore((state) => state.stance ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (threadId === null) {
      return;
    }
    const stamp = stampNow();
    api.read(threadId).then(
      (thread) => {
        applyFor(threadId, thread, stamp);
      },
      () => {
        // The hint stays hidden; events or the next thread switch can still set it.
      },
    );
  }, [api, threadId]);

  const choose = useCallback(
    async (mode: StanceChoice): Promise<void> => {
      if (threadId === null) {
        return;
      }
      const stamp = stampNow();
      try {
        applyFor(threadId, await api.choose(threadId, mode), stamp);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    },
    [api, threadId],
  );

  return { stance, failed, choose };
}
