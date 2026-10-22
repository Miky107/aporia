import type { ProjectFile } from "../domain/types.js";

/** Domain values are immutable within a transaction. Live camera state is absent from README. */
export function sameReadme(a: ProjectFile | undefined, b: ProjectFile): boolean {
  if (!a || a.title !== b.title || a.goal !== b.goal || a.mode !== b.mode) return false;
  if (a.nodes !== b.nodes || a.concepts !== b.concepts || a.coverage !== b.coverage) return false;
  return (
    a.figures.length === b.figures.length &&
    a.figures.every((f, i) => {
      const next = b.figures[i];
      return f.figure === next?.figure && f.latest === next.latest && f.title === next.title;
    })
  );
}
