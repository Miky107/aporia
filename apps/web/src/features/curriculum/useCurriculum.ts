import { useCallback, useEffect, useState } from "react";

import { CurriculumApiError, getCoverage, getCurriculum } from "./api";
import type { CoverageRow, CurriculumVersion } from "./api";

export type CurriculumState =
  | { readonly kind: "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "error" }
  | {
      readonly kind: "ready";
      readonly version: CurriculumVersion;
      readonly coverage: readonly CoverageRow[];
    };

export interface CurriculumData {
  readonly state: CurriculumState;
  readonly reload: () => void;
  /** Reads again without passing through the loading state, so what is on screen stays until the new data lands. */
  readonly refresh: () => void;
}

/** The newest curriculum of a thread with its coverage. A 404 means no version yet; coverage failing is not fatal. */
export async function loadCurriculum(threadId: string): Promise<CurriculumState> {
  try {
    const [version, coverage] = await Promise.all([
      getCurriculum(threadId),
      getCoverage(threadId).catch((): CoverageRow[] => []),
    ]);
    return { kind: "ready", version, coverage };
  } catch (error) {
    return error instanceof CurriculumApiError && error.status === 404
      ? { kind: "empty" }
      : { kind: "error" };
  }
}

/** Loads the curriculum for `threadId` (none when null) and reloads it on demand. */
export function useCurriculum(threadId: string | null): CurriculumData {
  const [state, setState] = useState<CurriculumState>({ kind: "loading" });
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (threadId === null) {
      return undefined;
    }
    let live = true;
    void loadCurriculum(threadId).then((next) => {
      if (live) {
        setState(next);
      }
    });
    return () => {
      live = false;
    };
  }, [threadId, round]);

  const reload = useCallback(() => {
    setState({ kind: "loading" });
    setRound((value) => value + 1);
  }, []);

  const refresh = useCallback(() => {
    setRound((value) => value + 1);
  }, []);

  return { state, reload, refresh };
}
