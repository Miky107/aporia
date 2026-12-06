import { figureEntry } from "../domain/figures.js";
import type { ProjectFile } from "../domain/types.js";
import type { FigureState } from "../shared/types.js";

interface PollInput {
  readonly version?: number | undefined;
  readonly card?: string | undefined;
  readonly known?: { rev: number; state: FigureState; locale: string } | undefined;
  readonly trail?: unknown;
  readonly readouts?: unknown;
  readonly view?: unknown;
}

/** True when the view's known state is the figure's: same revision, phase, language and live card. */
function sameState(
  input: PollInput,
  project: ProjectFile,
  entry: NonNullable<ReturnType<typeof figureEntry>>,
): boolean {
  if (!input.known || input.card !== entry.live?.card) return false;
  const { rev, state, locale } = input.known;
  return (
    rev === (entry.live?.rev ?? 0) &&
    state === entry.state &&
    locale === project.localization.locale
  );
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
  if (!sameState(input, project, entry)) return;
  return {
    unchanged: true,
    project: project.slug,
    figure: entry.figure,
    version: entry.latest,
    rev: input.known.rev,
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
