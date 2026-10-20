import { useEffect, useState } from "react";
import type { RefObject } from "react";

/**
 * Tracks the content width of an element, rounded to whole pixels so sub-pixel jitter does not
 * re-render. Keeps `initial` where ResizeObserver is missing (jsdom, very old browsers).
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, initial: number): number {
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === "undefined") {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const measured = Math.round(entries.at(-1)?.contentRect.width ?? 0);
      if (measured > 0) {
        setWidth(measured);
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return width;
}
