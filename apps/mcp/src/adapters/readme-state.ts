import type { ProjectFile } from "../domain/types.js";

/** Domain values are immutable within a transaction. Live camera state is absent from README. */
export function sameReadme(a: ProjectFile | undefined, b: ProjectFile): boolean {
  if (!a) return false;
  const fields = [
    "title",
    "goal",
    "mode",
    "continuation",
    "activeFigure",
    "nodes",
    "concepts",
    "coverage",
  ] as const;
  if (!fields.every((field) => a[field] === b[field])) return false;
  return (
    a.figures.length === b.figures.length &&
    a.figures.every((f, i) => {
      const next = b.figures[i];
      return f.figure === next?.figure && f.latest === next.latest && f.title === next.title;
    })
  );
}
