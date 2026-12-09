// The person's turn as it bears on the predict-then-reveal gate: a non-committal reply is not a prediction, two
// declines open a worked example (fading), two hints without progress open the answer with its explanation, and a
// stop ends the nudges and checks for that turn. Each rule is data plus a pure function over the project's nodes.
import { liveNodes } from "./nodes.js";
import type { ProjectFile, StoredNode } from "./types.js";

/** What an attempt entry says happened: the person declined, Aporia gave a hint, the person moved, or stopped. */
export const ATTEMPT_STATUSES = ["declined", "hint", "progress", "stopped"] as const;
export type AttemptStatus = (typeof ATTEMPT_STATUSES)[number];

/** Declines or hints in a row that change the support instead of asking again. */
export const SUPPORT_LIMIT = 2;

const FILLER =
  "(?:u+m+|h+m+|e+h+|pues|bueno|la verdad|honestly|really|sorry|perdon|lo siento|well|so)";
const NOTHING =
  "(?:no se|no lo se|nose|ni idea|no tengo (?:ni )?idea|no sabria(?: decir)?|no me acuerdo|idk|" +
  "i dont know|i do not know|i have no idea|dunno|no idea|no clue|not sure|no estoy segur[oa]|paso|pass|nada)";
const NON_COMMITTAL = new RegExp(`^(?:${FILLER} ?)*(?:${NOTHING})?(?: ?${FILLER})*$`);
const STOP = new RegExp(
  "^(?:(?:ok|vale|bueno|ya|please|por favor) ?)*(?:stop|i said stop|enough|basta|para|ya esta|ya basta|" +
    "quiero dejarlo|lo dejo|dejalo|dejemoslo|dejemoslo aqui|no mas|i want to stop|lets stop|i am done|im done|" +
    "that is enough|thats enough)(?: ?(?:please|por favor|ya|aqui|here|for now|por hoy))*$",
);

/** Lowercase, no diacritics, no punctuation, single spaces. */
const bare = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** An empty quote, a bare "?", or "no sé" / "I don't know" / "ni idea" with only filler around it. */
export const isNonCommittal = (quote: string | undefined): boolean =>
  quote === undefined || NON_COMMITTAL.test(bare(quote));

/** "stop", "basta", "ya está", "quiero dejarlo", "I said stop" and the like, as the whole reply. */
export const isStop = (quote: string | undefined): boolean =>
  quote !== undefined && STOP.test(bare(quote));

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
