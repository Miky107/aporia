import { useCallback, useEffect, useRef, useState } from "react";

import { t } from "../../i18n/t";
import { usePolling } from "../../lib/usePolling";
import type { MaterialAccepted, MaterialView } from "./api/types";
import type { LibraryApi } from "./libraryApi";
import { isSettling } from "./materialMessages";

export type LoadState = "loading" | "ready" | "error";

export interface Library {
  readonly items: readonly MaterialView[];
  readonly load: LoadState;
  /** The latest ingest or removal line, for the polite live region. */
  readonly notice: string;
  /** The material to draw the eye to: just added, or the existing copy of a duplicate. */
  readonly highlightId: string | null;
  readonly reload: () => void;
  readonly accept: (accepted: MaterialAccepted) => void;
  readonly removed: (material: MaterialView) => void;
  readonly announce: (line: string) => void;
}

/** Lines for materials that were still being read and now are not. */
function settledLines(before: readonly MaterialView[], after: readonly MaterialView[]): string[] {
  const settling = new Set(before.filter((item) => isSettling(item.status)).map((item) => item.id));
  return after
    .filter((item) => settling.has(item.id) && !isSettling(item.status))
    .map((item) =>
      item.status === "ready"
        ? t("materials.settled.ready", { title: item.title })
        : t("materials.settled.failed", { title: item.title }),
    );
}

function upsert(items: readonly MaterialView[], material: MaterialView): readonly MaterialView[] {
  return [material, ...items.filter((item) => item.id !== material.id)];
}

/** The owner's materials: first load, polling while any is being read, and local updates after add or remove. */
export function useLibrary(api: LibraryApi): Library {
  const [items, setItems] = useState<readonly MaterialView[]>([]);
  const [load, setLoad] = useState<LoadState>("loading");
  const [notice, setNotice] = useState("");
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const fetchAll = useCallback(async (): Promise<void> => {
    const next = await api.list();
    const lines = settledLines(itemsRef.current, next);
    setItems(next);
    setLoad("ready");
    if (lines.length > 0) {
      setNotice(lines.join(" "));
    }
  }, [api]);

  const reload = useCallback((): void => {
    setLoad("loading");
    fetchAll().catch(() => {
      setLoad("error");
    });
  }, [fetchAll]);

  useEffect(reload, [reload]);
  usePolling(fetchAll, load === "ready" && items.some((item) => isSettling(item.status)));

  const accept = useCallback((accepted: MaterialAccepted): void => {
    setItems((current) =>
      !accepted.created && current.some((item) => item.id === accepted.material.id)
        ? current
        : upsert(current, accepted.material),
    );
    setHighlightId(accepted.material.id);
  }, []);

  const removed = useCallback((material: MaterialView): void => {
    setItems((current) => current.filter((item) => item.id !== material.id));
    setHighlightId((current) => (current === material.id ? null : current));
    setNotice(t("materials.delete.done", { title: material.title }));
  }, []);

  return { items, load, notice, highlightId, reload, accept, removed, announce: setNotice };
}
