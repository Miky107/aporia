import type { ControlsView } from "./controls.js";
/** Leaving the visible figure stops reader-started playback without inventing a settled interaction. */
export function watchControlPlayback(view: ControlsView, figure: HTMLElement): () => void {
  const doc = figure.ownerDocument;
  let intersecting = true;
  const apply = (): void => {
    if (!intersecting || doc.visibilityState === "hidden") view.stopPlayback?.();
  };
  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          for (const entry of entries)
            if (entry.target === figure) intersecting = entry.isIntersecting;
          apply();
        })
      : undefined;
  observer?.observe(figure);
  doc.addEventListener("visibilitychange", apply);
  apply();
  return () => {
    observer?.disconnect();
    doc.removeEventListener("visibilitychange", apply);
  };
}
