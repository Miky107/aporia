import { figureEntry } from "../domain/figures.js";
import type { ProjectFile } from "../domain/types.js";
import type { FigureState } from "../shared/types.js";

interface PollInput {
  readonly version?: number | undefined;
  readonly known?: { rev: number; state: FigureState; locale: string } | undefined;
  readonly trail?: unknown;
  readonly readouts?: unknown;
  readonly view?: unknown;
}

/** A quiet poll needs only the project index: no figure read, render or write. */
export function unchangedPoll(
  input: PollInput,
  project: ProjectFile,
  target: { readonly figure: number; readonly version: number | undefined },
): Record<string, unknown> | undefined {
  if (!input.known || hasPendingState(input)) return;
  const entry = figureEntry(project, target.figure);
  if (!entry || !isLatest(input.version, target.version, entry.latest)) return;
  const { rev, state, locale } = input.known;
  if (
    rev !== (entry.live?.rev ?? 0) ||
    state !== entry.state ||
    locale !== project.localization.locale
  )
    return;
  return {
    unchanged: true,
    project: project.slug,
    figure: entry.figure,
    version: entry.latest,
    rev,
  };
}

function hasPendingState(input: PollInput): boolean {
  return input.trail !== undefined || input.readouts !== undefined || input.view !== undefined;
}

function isLatest(
  requested: number | undefined,
  target: number | undefined,
  latest: number,
): boolean {
  return requested === latest && (target === undefined || target === latest);
}
