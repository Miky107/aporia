import { useEffect, useRef } from "react";

import { listThreadMoments } from "../features/notebook/api/moments";
import { resolveStreamUrl } from "../features/session/api/streamUrl";
import { conversationStore } from "../features/session/conversation/conversationStore";
import { useSessionStream } from "../features/session/stream/SessionStreamProvider";
import { recoverLatestFigure } from "../features/thread/latestFigure";
import type { LatestFigureLoader } from "../features/thread/latestFigure";
import {
  attachPersistence,
  dropStaleSession,
  restoreThread,
} from "../features/thread/threadRecovery";
import type { RecoveryDeps, ResumePoint } from "../features/thread/threadRecovery";
import { useThreadDeepLink } from "../features/thread/threadDeepLink";
import { threadStore } from "../features/thread/threadStore";

const DEPS: RecoveryDeps = { thread: threadStore, conversation: conversationStore };

/** One moment is enough: every page carries the thread's newest figure in `latest`. */
const loadLatestFigure: LatestFigureLoader = async (threadId) =>
  (await listThreadMoments(threadId, { limit: 1 })).latest;

/**
 * Restores the saved thread on load, reconnects its stream from the last sequence, and keeps the
 * thread saved while it changes. The newest figure is rebuilt from the server when this device lost
 * it. The restore runs once even though effects run twice in development.
 */
export function useThreadRecovery(): void {
  const { connect } = useSessionStream();
  const resume = useRef<ResumePoint | null | undefined>(undefined);

  useEffect(() => {
    if (resume.current === undefined) {
      resume.current = restoreThread(window.localStorage, DEPS, resolveStreamUrl);
      void recoverLatestFigure(DEPS, loadLatestFigure);
    }
    let active = true;
    const point = resume.current;
    if (point !== null) {
      void connect(point.streamUrl, point.lastSeq).catch(() => {
        if (active) {
          dropStaleSession(conversationStore);
        }
      });
    }
    const persistence = attachPersistence(window.localStorage, DEPS);
    const onVisibility = (): void => {
      if (document.visibilityState === "hidden") {
        persistence.flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      persistence.dispose();
    };
  }, [connect]);
  // After the restore above: `/?thread=<id>` then opens that thread instead.
  useThreadDeepLink();
}
