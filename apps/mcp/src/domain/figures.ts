// Figure index of a project and the lifecycle state of one version (docs/UX.md §4).
import type { FigureState } from "../shared/types.js";
import type { FigureEntry, FigureVersion, ProjectFile } from "./types.js";

/** The number the next figure of the project takes (Fig. 1, Fig. 2…). */
export const nextFigure = (project: ProjectFile): number =>
  project.figures.reduce((max, f) => Math.max(max, f.figure), 0) + 1;

/** The index entry of a figure, if it exists. */
export const figureEntry = (project: ProjectFile, figure: number): FigureEntry | undefined =>
  project.figures.find((f) => f.figure === figure);

/** `question` until revealed when there is a question; `predicted` once a prediction waits; else `exploring`. */
export function stateOf(
  version: Pick<FigureVersion, "question" | "prediction" | "revealed">,
): FigureState {
  if (version.revealed || version.question === undefined) return "exploring";
  return version.prediction === undefined ? "question" : "predicted";
}

/** Stores the index entry of a saved version (insert or replace). */
export function indexFigure(project: ProjectFile, version: FigureVersion): ProjectFile {
  const entry: FigureEntry = {
    figure: version.figure,
    title: version.title,
    latest: version.version,
    state: stateOf(version),
    ...(version.library === undefined ? {} : { library: version.library }),
  };
  const others = project.figures.filter((f) => f.figure !== version.figure);
  const latest = figureEntry(project, version.figure)?.latest ?? 0;
  const keep = latest > version.version ? { ...entry, latest } : entry;
  return { ...project, figures: [...others, keep].sort((a, b) => a.figure - b.figure) };
}
