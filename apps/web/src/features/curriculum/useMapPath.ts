import { useEffect, useState } from "react";

import type { MapPathItem } from "../map/MapPath";
import { pathConcepts } from "./pathModel";
import { loadCurriculum } from "./useCurriculum";

/**
 * The thread's learning path with coverage, for the map. Null while there is no thread, no compiled path, or the
 * read failed: the map stays quiet rather than reporting it. `refreshKey` reads again when the thread moves on.
 */
export function useMapPath(
  threadId: string | null,
  refreshKey: number,
): readonly MapPathItem[] | null {
  const [items, setItems] = useState<readonly MapPathItem[] | null>(null);

  useEffect(() => {
    if (threadId === null) {
      setItems(null);
      return undefined;
    }
    let live = true;
    void loadCurriculum(threadId).then((state) => {
      if (live) {
        setItems(state.kind === "ready" ? pathConcepts(state.version, state.coverage) : null);
      }
    });
    return () => {
      live = false;
    };
  }, [threadId, refreshKey]);

  return items;
}
