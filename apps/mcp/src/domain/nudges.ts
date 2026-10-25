// The "Next:" line some tool results end with (aporia_begin, aporia_show, aporia_update, aporia_record): what the project's
// content leaves open, offered as options, never as a quota. A figure whose question waits for its prediction, a
// prediction waiting for its reveal, a revealed figure with no explanation recorded, a concept with no figure yet, a
// review that is due, and what the last switch of mode left open. Nothing when nothing is open, and never in create mode (the person leads there).
import { activeFigure } from "./continuation.js";
import { isDue } from "./review.js";
import { transitionNudges } from "./transitions.js";
import type { FigureEntry, ProjectFile } from "./types.js";

export interface NudgeOptions {
  readonly now: Date;
  /** The figure the result is about: its own state is already in the text. */
  readonly except?: number;
}

/** Most options one line offers. */
const MAX_OPTIONS = 2;
/** Kinds of node that explain what a figure showed. */
const EXPLAINING: ReadonlySet<string> = new Set(["evidence", "claim", "hypothesis", "concept"]);

const fig = (f: FigureEntry): string => `Fig. ${String(f.figure)}`;

/** Figures, other than `except`, in one lifecycle state. O(figures). */
const inState = (p: ProjectFile, state: FigureEntry["state"], except?: number): FigureEntry[] => {
  const active = activeFigure(p);
  return p.figures.filter(
    (f) =>
      f.figure === active &&
      f.activity !== "closed" &&
      f.activity !== "deferred" &&
      f.state === state &&
      f.figure !== except,
  );
};

/** A revealed figure that had a prediction and has nothing recorded that explains it. O(figures + nodes). */
function unexplained(p: ProjectFile, except?: number): FigureEntry[] {
  const live = p.nodes.filter((n) => n.supersededBy === undefined);
  const has = (figure: number, kinds: (k: string) => boolean): boolean =>
    live.some((n) => n.figure === figure && kinds(n.kind));
  return inState(p, "exploring", except).filter(
    (f) => has(f.figure, (k) => k === "prediction") && !has(f.figure, (k) => EXPLAINING.has(k)),
  );
}

type Rule = (p: ProjectFile, o: NudgeOptions) => string[];

/** The open options, most pressing first. */
const RULES: readonly Rule[] = [
  (p, o) =>
    inState(p, "question", o.except).map(
      (f) =>
        `${fig(f)} still waits for a prediction; ask its question in chat when it fits, then record it`,
    ),
  (p, o) =>
    inState(p, "predicted", o.except).map(
      (f) => `${fig(f)} has its prediction; reveal it with aporia_update (reveal true)`,
    ),
  (p, o) =>
    unexplained(p, o.except).map(
      (f) =>
        `${fig(f)} is revealed with no explanation recorded; ask what explains the difference and record it`,
    ),
  (p) => transitionNudges(p),
  (p) =>
    p.concepts
      .filter(
        (c) => c.figure === undefined && p.figures.length === 0 && p.continuation === undefined,
      )
      .slice(-1)
      .map(
        (c) =>
          `concept '${c.title}' has no figure yet; show one if the next question is about how it works`,
      ),
  (p, o) =>
    p.concepts
      .filter((c) => isDue(c.dueAt, o.now))
      .slice(0, 1)
      .map(
        (c) => `a review of '${c.title}' is due; one short question when the person has a moment`,
      ),
];

/** Every open option, in order of the rules. O(figures + nodes + concepts). */
export const nudgesOf = (project: ProjectFile, o: NudgeOptions): string[] =>
  project.mode === "create" ? [] : RULES.flatMap((rule) => rule(project, o));

/** One "Next:" line with the first options, or undefined when nothing is open. */
export function nextLine(project: ProjectFile, o: NudgeOptions): string | undefined {
  const options = nudgesOf(project, o).slice(0, MAX_OPTIONS);
  return options.length === 0 ? undefined : `Next, if it fits: ${options.join("; or ")}.`;
}

/** `text` with the "Next:" line appended when there is one. */
export const withNext = (text: string, project: ProjectFile, o: NudgeOptions): string => {
  const line = nextLine(project, o);
  return line === undefined ? text : `${text}\n${line}`;
};
