// Creating projects and allocating ids. Every operation returns a new ProjectFile; nothing is mutated.
import { firstChange } from "./modes.js";
import type { Mode, ProjectFile } from "./types.js";

const TITLE_MAX = 80;

export interface NewProject {
  readonly slug: string;
  readonly goal: string;
  readonly mode: Mode;
  readonly locale: string;
  /** Why the project starts in its mode (chosen by the agent, or the signal the server inferred it from). */
  readonly modeReason?: string;
}

/** A fresh project for a goal, in the person's words. */
export function createProject(input: NewProject, now: string): ProjectFile {
  const { slug, goal, mode, locale, modeReason = "set at the start" } = input;
  return {
    schemaVersion: 1,
    slug,
    title: goal.length > TITLE_MAX ? `${goal.slice(0, TITLE_MAX - 1)}…` : goal,
    mode,
    goal,
    localization: { locale },
    createdAt: now,
    updatedAt: now,
    nodes: [],
    edges: [],
    concepts: [],
    figures: [],
    coverage: [],
    bridges: [],
    seq: 0,
    modeHistory: [firstChange({ mode, reason: modeReason }, now)],
    turns: 0,
  };
}

/** Reserves the next id with a one-letter prefix (`n` node, `c` concept, `m` misconception). */
export function allocate(
  project: ProjectFile,
  prefix: string,
): { project: ProjectFile; id: string } {
  const seq = project.seq + 1;
  return { project: { ...project, seq }, id: `${prefix}${String(seq)}` };
}

/** Records the time of the last change. */
export const touch = (project: ProjectFile, now: string): ProjectFile => ({
  ...project,
  updatedAt: now,
});
