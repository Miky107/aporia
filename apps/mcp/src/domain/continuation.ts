import type { Continuation, ProjectFile } from "./types.js";

export interface ContinuationInput extends Omit<Continuation, "updatedAt" | "figure"> {
  readonly figure?: number | null | undefined;
}
export interface FigureActivity {
  readonly figure: number;
  readonly activity: "active" | "deferred" | "closed";
}

/** Preserve old project files without promoting all their unfinished figures. */
export function activeFigure(project: ProjectFile): number | undefined {
  if (project.activeFigure !== undefined) return project.activeFigure ?? undefined;
  return project.figures.filter((f) => f.activity !== "closed" && f.activity !== "deferred").at(-1)
    ?.figure;
}

/** A figure act makes this the current workspace; earlier work stays recoverable. */
export function activateFigure(project: ProjectFile, figure: number): ProjectFile {
  return {
    ...project,
    activeFigure: figure,
    figures: project.figures.map((f) => ({
      ...f,
      activity: f.figure === figure ? "active" : f.activity === "closed" ? "closed" : "deferred",
    })),
  };
}

/** Replace a compact checkpoint. Absence of a field clears a prior guess, not historical evidence. */
export function continueProject(
  project: ProjectFile,
  input: ContinuationInput,
  at: string,
): ProjectFile {
  if (input.figure != null && !project.figures.some((f) => f.figure === input.figure))
    throw new Error("continuation figure does not exist in this project");
  const { figure, ...rest } = input;
  const next = figure == null ? project : activateFigure(project, figure);
  return {
    ...next,
    ...(figure === null ? { activeFigure: null } : {}),
    continuation: { ...rest, ...(figure == null ? {} : { figure }), updatedAt: at },
  };
}

/** Conversational activity is separate from reveal state and never deletes a figure. */
export function setFigureActivity(project: ProjectFile, input: FigureActivity): ProjectFile {
  if (!project.figures.some((f) => f.figure === input.figure))
    throw new Error("figure activity references a missing figure");
  if (input.activity === "active") return activateFigure(project, input.figure);
  return {
    ...project,
    ...(activeFigure(project) === input.figure ? { activeFigure: null } : {}),
    figures: project.figures.map((f) =>
      f.figure === input.figure ? { ...f, activity: input.activity } : f,
    ),
  };
}

/** Internal context; the current message outranks this authored snapshot. */
export function continuationLines(project: ProjectFile): string[] {
  const c = project.continuation;
  const figure = activeFigure(project);
  return [
    ...(c === undefined
      ? []
      : [
          `Current task: ${c.focus}`,
          ...(c.gap === undefined ? [] : [`Unresolved: ${c.gap}`]),
          ...(c.returnTo === undefined ? [] : [`Return to: ${c.returnTo}`]),
          ...(c.next === undefined
            ? []
            : [`Proposed next move (revise from the current reply): ${c.next}`]),
          ...(c.relation === undefined ? [] : [`Visual evidence intended: ${c.relation}`]),
        ]),
    ...(figure === undefined ? [] : [`Current visual workspace: Fig. ${String(figure)}`]),
  ];
}
