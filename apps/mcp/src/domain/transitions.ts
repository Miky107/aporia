// Mode changes provide context, not a mandatory route back to an earlier purpose.
import { lastSwitch, MODE_GERUND } from "./modes.js";
import type { Mode, ProjectFile } from "./types.js";

const INTO: Readonly<Record<Mode, string>> = {
  learn: "address the current gap with enough support to continue the current goal",
  discover: "seek a testable answer and follow the current research goal",
  diagnose: "distinguish competing causes using observations that could refute them",
  build: "check the design against the current requirements and acceptance evidence",
  create: "develop and compare directions against the current creative purpose",
};

/** The authored return point is optional; a mode pair cannot establish one. */
export function transitionNudges(project: ProjectFile): string[] {
  const change = lastSwitch(project);
  if (change?.from === undefined || change.mode !== project.mode) return [];
  const focus = project.continuation?.focus ?? change.reason;
  const next = `continue ${MODE_GERUND[change.mode]}: ${focus}; ${INTO[change.mode]}`;
  const returnTo = project.continuation?.returnTo;
  return [
    next,
    ...(returnTo === undefined
      ? []
      : [`optional return point, only while it fits the current goal: ${returnTo}`]),
  ];
}
