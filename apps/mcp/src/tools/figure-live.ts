// The display state of the figure on screen (decision 003): every change the agent asks of a figure already shown (a
// reveal, a tour step, a highlight, a new version) advances the figure's `live` revision, which an open view polls through
// figure_state and applies in place. Only the latest version of a figure has a display state.
import { figureEntry, nextLive, withLive } from "../domain/figures.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import type { Shown } from "./figure-view.js";

/** True when `version` is the figure's latest saved version. O(figures). */
export const isLatest = (project: ProjectFile, version: FigureVersion): boolean =>
  figureEntry(project, version.figure)?.latest === version.version;

/**
 * The project with the figure's display state advanced to show `shown`; `fresh` drops the old set and focus (a new
 * version). Unchanged when `version` is not the latest. O(figures).
 */
export function recordLive(
  project: ProjectFile,
  version: FigureVersion,
  change: Shown & { readonly fresh?: boolean },
): ProjectFile {
  const entry = figureEntry(project, version.figure);
  if (entry === undefined || entry.latest !== version.version) return project;
  return withLive(project, version.figure, nextLive(entry.live, change));
}

/** Saves the advanced display state and returns the saved project. */
export async function saveLive(
  tx: StoreTx,
  project: ProjectFile,
  version: FigureVersion,
  change: Shown & { readonly fresh?: boolean },
): Promise<ProjectFile> {
  const next = recordLive(project, version, change);
  if (next !== project) await tx.save(next);
  return next;
}

/** What the view should show of `version` now: the figure's display state when it is the latest version, else nothing. */
export function liveShown(project: ProjectFile, version: FigureVersion): Shown {
  const live = isLatest(project, version) ? figureEntry(project, version.figure)?.live : undefined;
  return {
    ...(live?.set === undefined ? {} : { set: { ...live.set } }),
    ...(live?.focus === undefined ? {} : { focus: [...live.focus] }),
  };
}

/** The display revision of a version's figure; 0 before any change. O(figures). */
export const liveRev = (project: ProjectFile, version: FigureVersion): number =>
  figureEntry(project, version.figure)?.live?.rev ?? 0;
