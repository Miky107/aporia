// A switch of mode is a signal: what moved the work, and where it should go back to. The last switch becomes one option
// of the "Next, if it fits" line while the project stays in the mode it moved to.
import { historyOf, lastSwitch, MODE_GERUND } from "./modes.js";
import type { Mode, ModeChange, ProjectFile } from "./types.js";

type Nudge = (change: ModeChange, from: string) => string | undefined;

/** What a switch into each mode leaves open, by the mode it moved to. */
const INTO: Readonly<Record<Mode, Nudge>> = {
  learn: (c, from) =>
    `the gap that sent the work to learning was: ${c.reason}; return to ${from} when it is closed`,
  discover: (c, from) =>
    c.from === "learn"
      ? `the open question that came up was: ${c.reason}; seek a testable answer and follow the research goal, without requiring more study`
      : `the open question that came up was: ${c.reason}; return to ${from} once it has a testable answer`,
  diagnose: (c, from) =>
    `the failure that started the diagnosis was: ${c.reason}; take what it shows back to ${from}`,
  build: (c, from) =>
    c.from === "diagnose"
      ? `the fix being built comes from the diagnosis (${c.reason}); check it against the symptoms once it is built`
      : `the design started because ${c.reason}; check it against what ${from} left open`,
  create: () => undefined,
};

/** The switch came back to a mode the project had already been in. */
function isReturn(project: ProjectFile, change: ModeChange): boolean {
  const history = historyOf(project);
  return history.slice(0, history.indexOf(change)).some((c) => c.mode === change.mode);
}

/** The option the last switch leaves open, while the project is still in the mode it moved to. */
export function transitionNudges(project: ProjectFile): string[] {
  const change = lastSwitch(project);
  if (change?.from === undefined || change.mode !== project.mode) return [];
  const from = MODE_GERUND[change.from];
  if (isReturn(project, change))
    return [`back to ${MODE_GERUND[change.mode]} after ${from}; pick up what was left open there`];
  const nudge = INTO[change.mode](change, from);
  return nudge === undefined ? [] : [nudge];
}
