// What every figure act and record leaves behind for the next turn: concepts the act shows are linked to its figure,
// and the result ends with the content-based "Next:" options (domain/nudges.ts).
import { activateFigure } from "../domain/continuation.js";
import { linkConcepts, namesOf } from "../domain/figure-concepts.js";
import { withNext } from "../domain/nudges.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import type { ToolResult } from "./context.js";

/** Links the concepts a figure act names (title, focused pieces) to its figure and saves them; returns the project. */
export async function linkFigureAct(
  tx: StoreTx,
  project: ProjectFile,
  version: FigureVersion,
  focus: readonly string[] = [],
): Promise<ProjectFile> {
  const linked = activateFigure(
    linkConcepts(project, version.figure, namesOf(version.title, version.spec, focus)),
    version.figure,
  );
  if (linked !== project) await tx.save(linked);
  return linked;
}

/** The result with the "Next:" line appended to its text, when the project leaves something open. */
export function withNextLine(
  result: ToolResult,
  project: ProjectFile,
  o: { readonly now: Date; readonly except?: number },
): ToolResult {
  const [first, ...rest] = result.content;
  if (!first || first.type !== "text" || result.isError === true) return result;
  return { ...result, content: [{ ...first, text: withNext(first.text, project, o) }, ...rest] };
}
