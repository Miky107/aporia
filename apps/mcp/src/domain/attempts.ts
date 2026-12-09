// The person's turn as it bears on the predict-then-reveal gate: a non-committal reply is not a prediction, two
// declines open a worked example (fading), two hints without progress open the answer with its explanation, and a
// stop ends the nudges and checks for that turn. Declines and stops are the agent's reading of the person's reply,
// passed as the attempt status; no rule here matches words. Each rule is data plus a pure function over the nodes.
import { liveNodes } from "./nodes.js";
import type { ProjectFile, StoredNode } from "./types.js";

/** What an attempt entry says happened: the person declined, Aporia gave a hint, the person moved, or stopped. */
export const ATTEMPT_STATUSES = ["declined", "hint", "progress", "stopped"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

/** Declines or hints in a row that change the support instead of asking again. */
export const SUPPORT_LIMIT = 2;

/** True when the quote carries no letters or digits in any script: empty, whitespace or punctuation only, such as "?". */
const NO_CONTENT = /^[^\p{L}\p{N}]*$/u;

/**
 * An empty quote or one with no letters or digits ("?", "..."). This is the only reply the server judges itself, since
 * it reads no words of any human language: a reply that says the person does not know is recorded by the agent as
 * attempt status declined, and the person's wish to stop as attempt status stopped.
 */
export const isNonCommittal = (quote: string | undefined): boolean =>
  quote === undefined || NO_CONTENT.test(quote);

/** Declines and hints since the last progress or prediction on the same figure (or with no figure). */
export interface SupportCount {
  readonly declines: number;
  readonly hints: number;
}

const sameFigure = (node: StoredNode, figure: number | undefined): boolean =>
  node.figure === figure;
const resets = (node: StoredNode): boolean =>
  node.kind === "prediction" || (node.kind === "attempt" && node.status === "progress");

/** O(nodes). */
export function supportCount(project: ProjectFile, figure: number | undefined): SupportCount {
  const nodes = liveNodes(project).filter((n) => sameFigure(n, figure));
  const since = nodes.slice(nodes.findLastIndex(resets) + 1);
  const count = (status: AttemptStatus): number =>
    since.filter((n) => n.kind === "attempt" && n.status === status).length;
  return { declines: count("declined"), hints: count("hint") };
}

/** The support the count calls for now, as a directive; undefined while asking again still fits. */
export function supportStep(count: SupportCount): string | undefined {
  if (count.declines >= SUPPORT_LIMIT)
    return (
      "Two declines in a row: show a worked example now (provenance aporia), complete except its last step, " +
      "and leave only that step to the person (fading). Do not ask for a prediction again."
    );
  if (count.hints >= SUPPORT_LIMIT)
    return (
      "Two hints without progress: give the answer now with its explanation (provenance aporia), " +
      "then return to the task. No third hint."
    );
  return undefined;
}

/** True when the count lets a figure reveal without a prediction: the worked example or the answer is the reveal. */
export const supportOpensReveal = (count: SupportCount): boolean =>
  supportStep(count) !== undefined;

/** The project marked as stopped for its current record turn. */
export const stopped = (project: ProjectFile): ProjectFile => ({
  ...project,
  stoppedTurn: project.turns ?? 0,
});

/** True while the turn the person stopped in is still the current one: no nudges, no checks. */
export const isStoppedNow = (project: ProjectFile): boolean =>
  project.stoppedTurn !== undefined && project.stoppedTurn === (project.turns ?? 0);
