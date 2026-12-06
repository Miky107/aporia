import type { LiveState } from "../shared/types.js";
// The display state of the figure on screen (decision 003: one live figure, updated in place and kept live by polling): every change the agent asks of a figure already shown (a
// reveal, a tour step, a highlight, a new version) advances the figure's `live` revision, which an open view polls through
// figure_state and applies in place. Only the latest version of a figure has a display state.
import { presentationOf, presentationState, type PresentationState } from "@aporia/scene-runtime";
import { figureEntry, nextLive, withLive } from "../domain/figures.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import type { Shown } from "./figure-view.js";

/** One change of the display state: what to show, whether it is a new version (`fresh`), and the card it opens (`card`). */
export type LiveWrite = Shown & { readonly fresh?: boolean; readonly card?: string };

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
  change: LiveWrite,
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
  change: LiveWrite,
): Promise<ProjectFile> {
  const next = recordLive(project, version, change);
  if (next !== project) {
    const live = figureEntry(next, version.figure)?.live;
    await tx.saveFigure({ ...version, ...(live ? { live } : {}) });
    await tx.save(next);
  }
  return next;
}

/** What the view should show of `version` now: the figure's display state when it is the latest version, else nothing. */
export function liveShown(project: ProjectFile, version: FigureVersion): Shown {
  const live = isLatest(project, version)
    ? figureEntry(project, version.figure)?.live
    : version.live;
  const defaults = defaultShown(version.spec, live?.presentation);
  return { ...defaults, ...liveFields(live), ...mergedShownSet(defaults.set, live?.set) };
}
function defaultShown(spec: unknown, id: string | undefined): Shown {
  const presentation = id ?? presentationOf(spec)?.initial;
  const state = presentationState(spec, presentation);
  return { ...(presentation === undefined ? {} : { presentation }), ...stateDefaults(state) };
}
function stateDefaults(state: PresentationState | undefined): Shown {
  if (!state) return {};
  return {
    ...(state.params === undefined ? {} : { set: state.params }),
    ...(state.focus === undefined ? {} : { focus: state.focus }),
  };
}
function liveFields(live: LiveState | undefined): Shown {
  if (!live) return {};
  return Object.fromEntries(Object.entries(live).filter(([key]) => key !== "rev"));
}
function mergedShownSet(a: Shown["set"], b: Shown["set"]): Shown {
  return a === undefined && b === undefined ? {} : { set: { ...a, ...b } };
}
