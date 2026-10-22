// The figure this server process last showed or updated, overall and per project, kept in memory only. A view that
// receives no usable tool result (a host that drops it, a side panel opened later) asks figure_state for it (`latest`).
export interface ShownRef {
  readonly project: string;
  readonly figure: number;
}

const byProject = new Map<string, number>();
let last: ShownRef | undefined;

/** Notes a figure act (aporia_show, aporia_update) on `figure` of `project`. O(1). */
export function noteShown(project: string, figure: number): void {
  byProject.set(project, figure);
  last = { project, figure };
}

/** The last figure shown in `project`, or in any project when none is given. O(1). */
export function latestShown(project?: string): ShownRef | undefined {
  if (project === undefined) return last;
  const figure = byProject.get(project);
  return figure === undefined ? undefined : { project, figure };
}

/** Forgets every figure (tests). */
export function forgetShown(): void {
  byProject.clear();
  last = undefined;
}
