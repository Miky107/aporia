// aporia_record: appends what the person said, or what the graph now knows, to the project: concepts, evidence,
// misconceptions, predictions, decisions, claims, sources, coverage and bridges. A prediction on a figure is attached to
// the figure's latest version, so the reveal can open (docs/DESIGN.md §3.1).
import { z } from "zod";
import { touch } from "../domain/project.js";
import { figureEntry, indexFigure } from "../domain/figures.js";
import { type FigurePrediction, applyRecord } from "../domain/record.js";
import {
  CONCEPT_STATUSES,
  EVIDENCE_TYPES,
  NODE_KINDS,
  PROVENANCES,
  type ProjectFile,
} from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import { TOOL, type Provenance } from "../shared/types.js";
import {
  ToolFailure,
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  requireProject,
  textResult,
} from "./context.js";
import { withPrediction } from "./figure-version.js";

const RECORD_KINDS = [...NODE_KINDS, "misconception", "coverage", "bridge"] as const;

const entry = z.object({
  kind: z
    .enum(RECORD_KINDS)
    .describe("What the entry is. A prediction with figure is what opens that figure's reveal."),
  text: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .describe("The entry, in English. Quote the person in quote."),
  quote: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .optional()
    .describe("The person's own words, exactly as they wrote them."),
  provenance: z
    .enum(PROVENANCES)
    .describe(
      "person (said in chat), person-figure (predicted on the figure), measured, assumed, source, computed or aporia.",
    ),
  concept: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("Concept the entry is about; created when it is new."),
  status: z
    .string()
    .min(1)
    .max(40)
    .optional()
    .describe(`Concept status (${CONCEPT_STATUSES.join(", ")}), or closed for a misconception.`),
  evidenceType: z
    .enum(EVIDENCE_TYPES)
    .optional()
    .describe("For evidence: interpret, solve, justify or transfer."),
  tension: z
    .boolean()
    .optional()
    .describe("Evidence that contradicts the concept: its next review comes sooner."),
  links: z
    .array(z.string().min(1))
    .max(20)
    .optional()
    .describe("Ids of nodes this one links to, as aporia_project lists them."),
  figure: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("The figure this entry is about; for a prediction, the figure it predicts."),
  supersedes: z
    .string()
    .min(1)
    .optional()
    .describe("Id of the node this one replaces. The old node stays in the history."),
});

const shape = {
  project: z.string().min(1).describe("Slug of the project."),
  entries: z
    .array(entry)
    .min(1)
    .max(50)
    .describe("Entries in order. The first invalid one refuses the whole batch."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

const personal = (provenance: Provenance): provenance is "person" | "person-figure" =>
  provenance === "person" || provenance === "person-figure";

/** Attaches the first prediction to the figure's latest unrevealed version; later ones stay as nodes only. */
async function attachPrediction(
  tx: StoreTx,
  project: ProjectFile,
  prediction: FigurePrediction,
  now: string,
): Promise<ProjectFile> {
  const latest = figureEntry(project, prediction.figure)?.latest;
  if (latest === undefined)
    throw new ToolFailure(
      `no figure ${String(prediction.figure)} in this project; aporia_project lists the figures`,
    );
  if (!personal(prediction.provenance)) {
    throw new ToolFailure(
      "a prediction on a figure is the person's: use provenance person or person-figure",
    );
  }
  const version = await tx.loadFigure(prediction.figure, latest);
  if (version === undefined || version.revealed || version.prediction !== undefined) return project;
  const committed = withPrediction(version, {
    kind: version.expects ?? "choice_free",
    value: prediction.label,
    label: prediction.label,
    provenance: prediction.provenance,
    at: now,
  });
  await tx.saveFigure(committed);
  return indexFigure(project, committed);
}

/** The ids the batch created, the state of each figure it predicted, and the next move: reveal the figures now waiting. */
function summaryOf(
  created: readonly string[],
  predictions: readonly FigurePrediction[],
  project: ProjectFile,
): string {
  const ids = created.length === 0 ? "Recorded." : `Recorded ${created.join(", ")}.`;
  const figures = [...new Set(predictions.map((p) => p.figure))];
  const states = figures.map(
    (figure) => `Fig. ${String(figure)} is ${figureEntry(project, figure)?.state ?? "unknown"}.`,
  );
  const waiting = figures.filter((figure) => figureEntry(project, figure)?.state === "predicted");
  const next =
    waiting.length === 0
      ? "Next: aporia_show the next question, or aporia_project to read the graph."
      : `Next: once the person is ready, reveal ${waiting.map((figure) => `Fig. ${String(figure)}`).join(", ")} with aporia_show (figure, reveal true).`;
  return [ids, ...states, next].join(" ");
}

async function record(deps: ToolDeps, input: Input): Promise<ToolResult> {
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    const applied = applyRecord(project, input.entries, now);
    let current = touch(applied.project, now);
    for (const prediction of applied.predictions)
      current = await attachPrediction(tx, current, prediction, now);
    await tx.save(current);
    return textResult(summaryOf(applied.created, applied.predictions, current), {
      structuredContent: { project: input.project, created: [...applied.created] },
    });
  });
}

export const recordTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.record,
    title: "Record what the person said",
    description:
      "Record entries in the project: concepts, evidence, misconceptions, predictions, decisions, claims, sources, coverage and " +
      "bridges. Quote the person in quote. A prediction with figure opens that figure's reveal.",
    shape,
    handler: (input) => record(deps, input),
  });
