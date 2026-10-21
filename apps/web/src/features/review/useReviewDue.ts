import { useEffect, useState } from "react";

import { getReviewSummary } from "./api/review";

/**
 * How many review prompts and challenges are due now, or null until known or when the summary cannot be read.
 * Refreshed when the page becomes visible again; a failure stays silent, the count is only a hint.
 */
export function useReviewDue(): number | null {
  const [due, setDue] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const summary = await getReviewSummary();
        if (alive) {
          setDue(summary.dueCount + summary.challengeDueCount);
        }
      } catch {
        if (alive) {
          setDue(null);
        }
      }
    };
    const onVisible = (): void => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };
    void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return due;
}
