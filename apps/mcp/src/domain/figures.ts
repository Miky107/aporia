// Figure index of a project and the lifecycle state of one version.
import type { FigureState, LiveState } from "../shared/types.js";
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
  const prior = figureEntry(project, version.figure);
  const latest = prior?.latest ?? 0;
  const indexed = prior?.activity === undefined ? entry : { ...entry, activity: prior.activity };
  const live = prior?.live === undefined ? indexed : { ...indexed, live: prior.live };
  const keep = latest > version.version ? { ...live, latest } : live;
  return { ...project, figures: [...others, keep].sort((a, b) => a.figure - b.figure) };
}

/** What one change asks the figure on screen to show; an absent field keeps what it showed. */
export interface LiveChange {
  /** The card that is live from now on (an `aporia_show`); absent keeps the current one. */
  readonly card?: string;
  readonly transition?: "cut" | "animate";
  readonly presentation?: string;
  readonly view?: NonNullable<LiveState["view"]>;
  readonly set?: Readonly<Record<string, number>>;
  readonly focus?: readonly string[];
  /** A new version replaced the shown one: its params and parts may differ, so the old set and focus are dropped. */
  readonly fresh?: boolean;
}

function mergedSet(prior: LiveState["set"], change: LiveChange["set"]): LiveState["set"] {
  return change === undefined ? prior : { ...prior, ...change };
}

/** The figure's display state after one change: the next revision, the new set and focus over the kept ones. O(set + focus). */
export function nextLive(prior: LiveState | undefined, change: LiveChange): LiveState {
  const { fresh, ...patch } = change;
  const kept = fresh === true ? undefined : prior;
  const set = mergedSet(kept?.set, change.set);
  return {
    ...kept,
    ...patch,
    rev: (prior?.rev ?? 0) + 1,
    ...cardOf(prior, change),
    ...presentationRevision(prior, change),
    ...(set === undefined ? {} : { set: { ...set } }),
  };
}
function cardOf(prior: LiveState | undefined, change: LiveChange): Pick<LiveState, "card"> {
  const card = change.card ?? prior?.card;
  return card === undefined ? {} : { card };
}
function presentationRevision(
  prior: LiveState | undefined,
  change: LiveChange,
): Pick<LiveState, "presentationRevision"> {
  if (change.presentation === undefined && prior?.presentationRevision === undefined) return {};
  const revision = prior?.presentationRevision ?? 0;
  return {
    presentationRevision:
      change.presentation !== undefined && change.presentation !== prior?.presentation
        ? revision + 1
        : revision,
  };
}

/** The project with the figure's display state replaced. O(figures). */
export const withLive = (project: ProjectFile, figure: number, live: LiveState): ProjectFile => ({
  ...project,
  figures: project.figures.map((f) => (f.figure === figure ? { ...f, live } : f)),
});
