import { useCallback, useEffect, useState } from "react";
import { useStore } from "zustand";

import { resolveStreamUrl } from "../session/api/streamUrl";
import { archiveThread, listThreads } from "../session/api/threads";
import type { Thread } from "../session/contracts";
import { conversationStore } from "../session/conversation/conversationStore";
import { useSessionStream } from "../session/stream/SessionStreamProvider";
import { threadStore } from "./threadStore";
import { dropStaleSession } from "./threadRecovery";
import { startNewThread, switchThread } from "./threadSwitch";
import type { ThreadRef } from "./threadSwitch";

const DEPS = { thread: threadStore, conversation: conversationStore };

export interface ThreadList {
  readonly threads: readonly Thread[];
  readonly currentId: string | null;
  readonly failed: boolean;
  readonly select: (thread: Thread) => void;
  readonly archive: (thread: Thread) => void;
  readonly startNew: () => void;
}

/**
 * The learner's open threads plus the switch, archive and new-thread actions. Each action closes the
 * stream of the thread being left before it changes the stores, so no late event reaches the new one.
 */
export function useThreadList(): ThreadList {
  const currentId = useStore(conversationStore, (state) => state.threadId);
  const [threads, setThreads] = useState<readonly Thread[]>([]);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      setThreads(await listThreads());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const startNew = useStartNewThread();
  const open = useOpenThread();

  const select = useCallback(
    (thread: Thread) => {
      open({ threadId: thread.id, title: thread.title });
    },
    [open],
  );

  const archiveAndReload = useCallback(
    async (thread: Thread): Promise<void> => {
      try {
        await archiveThread(thread.id);
      } catch {
        setFailed(true);
        return;
      }
      if (conversationStore.getState().threadId === thread.id) {
        startNew();
      }
      await load();
    },
    [load, startNew],
  );

  const archive = useCallback(
    (thread: Thread) => {
      void archiveAndReload(thread);
    },
    [archiveAndReload],
  );

  return { threads, currentId, failed, select, archive, startNew };
}

/** Opens a thread as picking it in the list does: closes the current stream, switches, reconnects. */
export function useOpenThread(): (target: ThreadRef) => void {
  const { connect, actor } = useSessionStream();
  return useCallback(
    (target: ThreadRef) => {
      actor.send({ type: "DISCONNECT" });
      const point = switchThread(window.localStorage, DEPS, target, resolveStreamUrl);
      if (point !== null) {
        void connect(point.streamUrl, point.lastSeq).catch(() => {
          dropStaleSession(conversationStore);
        });
      }
    },
    [actor, connect],
  );
}

/** Leaves the current thread for the empty first view: closes its stream, then clears the stores. */
export function useStartNewThread(): () => void {
  const { actor } = useSessionStream();
  return useCallback(() => {
    actor.send({ type: "DISCONNECT" });
    startNewThread(window.localStorage, DEPS);
  }, [actor]);
}

/** For pages outside the conversation: the next load of the home page opens the empty first view. */
export function leaveForNewThread(): void {
  startNewThread(window.localStorage, DEPS);
}
