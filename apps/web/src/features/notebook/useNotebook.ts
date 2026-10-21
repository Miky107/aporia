import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Notebook, Thread } from "@aporia/core/generated";

import { ApiError } from "../session/api/http";
import type { MomentRef } from "./api/moments";
import type { NotebookApi } from "./notebookApi";

export type Explanation = Notebook["explanations"][number];

export interface NotebookData {
  readonly thread: Thread;
  readonly notebook: Notebook;
  readonly explanations: readonly Explanation[];
  readonly explanationsCursor: string | null;
  readonly moments: readonly MomentRef[];
  readonly momentsCursor: string | null;
}

export type NotebookLoad =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | { readonly kind: "ready"; readonly data: NotebookData };

export type LangStatus = "idle" | "saving" | "saved" | "failed";
export type RestoreStatus = "idle" | "restoring" | "failed";
export type MoreTarget = "explanations" | "moments";

export interface NotebookController {
  readonly load: NotebookLoad;
  readonly archived: boolean;
  readonly langStatus: LangStatus;
  readonly loadingMore: MoreTarget | null;
  readonly restoreStatus: RestoreStatus;
  readonly retry: () => void;
  /** Takes an archived thread out of the archive. */
  readonly restore: () => void;
  readonly setLang: (lang: string) => void;
  readonly loadMore: (target: MoreTarget) => void;
}

async function fetchAll(api: NotebookApi, threadId: string): Promise<NotebookData> {
  const [thread, notebook, moments] = await Promise.all([
    api.getThread(threadId),
    api.getNotebook(threadId),
    api.listMoments(threadId),
  ]);
  return {
    thread,
    notebook,
    explanations: notebook.explanations,
    explanationsCursor: notebook.nextCursor,
    moments: moments.items,
    momentsCursor: moments.nextCursor,
  };
}

async function fetchMore(
  api: NotebookApi,
  data: NotebookData,
  target: MoreTarget,
): Promise<Partial<NotebookData>> {
  const threadId = data.thread.id;
  if (target === "explanations") {
    const page = await api.getNotebook(threadId, data.explanationsCursor ?? undefined);
    return {
      explanations: [...data.explanations, ...page.explanations],
      explanationsCursor: page.nextCursor,
    };
  }
  const page = await api.listMoments(threadId, data.momentsCursor ?? undefined);
  return { moments: [...data.moments, ...page.items], momentsCursor: page.nextCursor };
}

function useNotebookLoad(
  api: NotebookApi,
  threadId: string,
): [NotebookLoad, (next: NotebookLoad) => void, () => void] {
  const [load, setLoad] = useState<NotebookLoad>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setLoad({ kind: "loading" });
    fetchAll(api, threadId).then(
      (data) => {
        if (live) setLoad({ kind: "ready", data });
      },
      () => {
        if (live) setLoad({ kind: "error" });
      },
    );
    return () => {
      live = false;
    };
  }, [api, threadId, attempt]);
  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);
  return [load, setLoad, retry];
}

/** Unarchives the thread; on success the caller swaps in the thread the server returned. */
function useRestore(
  api: NotebookApi,
  threadId: string,
  onRestored: (thread: Thread) => void,
): [RestoreStatus, () => void] {
  const [status, setStatus] = useState<RestoreStatus>("idle");
  const restore = useCallback(() => {
    setStatus("restoring");
    api.unarchive(threadId).then(
      (thread) => {
        onRestored(thread);
        setStatus("idle");
      },
      () => {
        setStatus("failed");
      },
    );
  }, [api, threadId, onRestored]);
  return [status, restore];
}

/** Fetches the next page of one long list and appends it to whatever is loaded by then. */
function useLoadMore(
  api: NotebookApi,
  loadRef: RefObject<NotebookLoad>,
  setLoad: (next: NotebookLoad) => void,
  setLoadingMore: (target: MoreTarget | null) => void,
): (target: MoreTarget) => void {
  return useCallback(
    (target: MoreTarget) => {
      const current = loadRef.current;
      if (current.kind !== "ready") return;
      setLoadingMore(target);
      fetchMore(api, current.data, target)
        .then((patch) => {
          const latest = loadRef.current;
          if (latest.kind === "ready")
            setLoad({ kind: "ready", data: { ...latest.data, ...patch } });
        })
        .catch(() => undefined)
        .finally(() => {
          setLoadingMore(null);
        });
    },
    [api, loadRef, setLoad, setLoadingMore],
  );
}

/** Loads one thread's notebook, its figures and the thread itself; pages the long lists and sets the thread language. */
export function useNotebook(api: NotebookApi, threadId: string): NotebookController {
  const [load, setLoad, retry] = useNotebookLoad(api, threadId);
  const [langStatus, setLangStatus] = useState<LangStatus>("idle");
  const [conflict, setConflict] = useState(false);
  const [loadingMore, setLoadingMore] = useState<MoreTarget | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;

  const replaceThread = useCallback(
    (thread: Thread) => {
      const current = loadRef.current;
      if (current.kind === "ready") setLoad({ kind: "ready", data: { ...current.data, thread } });
    },
    [setLoad],
  );
  const onRestored = useCallback(
    (thread: Thread) => {
      setConflict(false);
      replaceThread(thread);
    },
    [replaceThread],
  );
  const [restoreStatus, restore] = useRestore(api, threadId, onRestored);

  const setLang = useCallback(
    (lang: string) => {
      setLangStatus("saving");
      api.setLang(threadId, lang).then(
        (thread) => {
          replaceThread(thread);
          setLangStatus("saved");
        },
        (error: unknown) => {
          if (error instanceof ApiError && error.status === 409) setConflict(true);
          setLangStatus("failed");
        },
      );
    },
    [api, threadId, replaceThread],
  );

  const loadMore = useLoadMore(api, loadRef, setLoad, setLoadingMore);

  const archived = conflict || (load.kind === "ready" && load.data.thread.state === "archived");
  return {
    load,
    archived,
    langStatus,
    loadingMore,
    restoreStatus,
    retry,
    restore,
    setLang,
    loadMore,
  };
}
