import { useEffect, useState } from "react";

import { matchesQuery, REDUCED_MOTION_QUERY } from "./mediaQueries";

/** Matches --motion-fast: how long a popover takes to leave. */
const EXIT_MS = 140;

export interface Presence {
  /** Render the element. */
  readonly mounted: boolean;
  /** The element is on its way out: play the exit animation, then it unmounts. */
  readonly leaving: boolean;
}

/**
 * Keeps a closed popover mounted for its exit animation. Without animations (reduced motion, or no matchMedia as in
 * jsdom) it unmounts at once, so nothing lingers that cannot be seen leaving.
 */
export function usePresence(open: boolean): Presence {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) {
    setMounted(true);
  }
  const animates = typeof window.matchMedia === "function" && !matchesQuery(REDUCED_MOTION_QUERY);
  if (!open && mounted && !animates) {
    setMounted(false);
  }
  useEffect(() => {
    if (open || !mounted) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, EXIT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [open, mounted]);
  return { mounted, leaving: mounted && !open };
}
