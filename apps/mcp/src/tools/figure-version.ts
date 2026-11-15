// Figure versions as values: a new figure, a patched version, a prediction, the reveal guard and the save that keeps the
// project's figure index in step. Each builder returns a new version; a call that changes nothing returns the same object.
import { supportCount, supportOpensReveal } from "../domain/attempts.js";
import { draftHash } from "./figure-review.js";
import { sameQuestion, compatibleTrail } from "../scenes/continuity.js";
import { addedIds } from "../domain/added.js";
import { indexFigure } from "../domain/figures.js";
import { liveNodes } from "../domain/nodes.js";
import { touch } from "../domain/project.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import { questionOf } from "../scenes/truth.js";
import type { StoreTx } from "../ports/store.js";
import type { Prediction } from "../shared/types.js";
import { ToolFailure } from "./context.js";

type Display = FigureVersion["display"];

/** The question fields a version carries, taken from its spec. */
const questionFields = (spec: unknown): Pick<FigureVersion, "question" | "expects"> => {
  const question = questionOf(spec);
  return {
    ...(question === undefined ? {} : { question: question.text }),
    ...(question?.expects === undefined ? {} : { expects: question.expects }),
  };
};

export interface NewFigure {
  readonly figure: number;
  readonly title: string;
  readonly spec: unknown;
  readonly library?: string | undefined;
  readonly display: Display;
  readonly now: string;
}

/** Version 1 of a new figure: unrevealed, with no trail or readings yet. */
export function firstVersion(input: NewFigure): FigureVersion {
  return {
    figure: input.figure,
    version: 1,
    title: input.title,
    spec: input.spec,
    ...(input.library === undefined ? {} : { library: input.library }),
    createdAt: input.now,
    ...questionFields(input.spec),
    revealed: false,
    trail: [],
    readouts: [],
    added: [],
    display: input.display,
  };
}

/** Version n+1 after a patch: unrevealed, carrying the prediction already made, marking what the patch added. */
export function nextVersion(
  prior: FigureVersion,
  change: { readonly spec: unknown; readonly title: string; readonly now: string },
): FigureVersion {
  return {
    figure: prior.figure,
    version: prior.version + 1,
    title: change.title,
    spec: change.spec,
    ...(prior.library === undefined ? {} : { library: prior.library }),
    createdAt: change.now,
    ...(prior.review !== undefined && draftHash(prior.spec, "") === draftHash(change.spec, "")
      ? { review: prior.review }
      : {}),
    ...questionFields(change.spec),
    ...(!sameQuestion(prior.spec, change.spec) || prior.prediction === undefined
      ? {}
      : { prediction: prior.prediction }),
    revealed: sameQuestion(prior.spec, change.spec) && prior.revealed,
    trail: compatibleTrail(prior, change.spec),
    readouts: [],
    added: addedIds(prior.spec, change.spec),
    display: prior.display,
  };
}

/** A figure with a question reveals only after its prediction: on the version, or as a recorded prediction node. */
export function assertPredicted(project: ProjectFile, version: FigureVersion): void {
  if (version.question === undefined || version.prediction !== undefined) return;
  if (supportOpensReveal(supportCount(project, version.figure))) return;
  if (
    version.version === 1 &&
    liveNodes(project).some((n) => n.kind === "prediction" && n.figure === version.figure)
  )
    return;
  throw new ToolFailure(
    `Fig. ${String(version.figure)} asks "${version.question}". Record the person's prediction first ` +
      `(ask in chat, then aporia_record with kind "prediction", figure ${String(version.figure)} and their literal quote), then reveal.`,
  );
}

/** The version revealed. The truth stays hidden until the prediction is in; a revealed version returns unchanged. */
export function revealed(project: ProjectFile, version: FigureVersion): FigureVersion {
  if (version.revealed) return version;
  assertPredicted(project, version);
  return { ...version, revealed: true };
}

/** The version with the person's prediction, recorded from chat, attached. */
export const withPrediction = (version: FigureVersion, prediction: Prediction): FigureVersion => ({
  ...version,
  prediction,
});

/** The version with another display mode; unchanged when the mode is the same or not given. */
export const withDisplay = (version: FigureVersion, display: Display | undefined): FigureVersion =>
  display === undefined || display === version.display ? version : { ...version, display };

/** Saves a version and re-indexes the project in one step; returns the saved project. */
export async function saveFigure(
  tx: StoreTx,
  project: ProjectFile,
  version: FigureVersion,
  now: string,
): Promise<ProjectFile> {
  const next = touch(indexFigure(project, version), now);
  await tx.saveFigure(version);
  await tx.save(next);
  return next;
}
