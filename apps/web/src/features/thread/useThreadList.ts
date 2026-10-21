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
  const { connect, actor } = useSessionStream();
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

  const startNew = useCallback(() => {
    actor.send({ type: "DISCONNECT" });
    startNewThread(window.localStorage, DEPS);
  }, [actor]);

  const select = useCallback(
    (thread: Thread) => {
      actor.send({ type: "DISCONNECT" });
      const point = switchThread(
        window.localStorage,
        DEPS,
        { threadId: thread.id, title: thread.title },
        resolveStreamUrl,
      );
      if (point !== null) {
        void connect(point.streamUrl, point.lastSeq).catch(() => {
          dropStaleSession(conversationStore);
        });
      }
    },
    [actor, connect],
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
