// aporia_record: appends what the person said, or what the graph now knows, to the project: concepts, evidence,
// misconceptions, predictions, decisions, claims, sources, coverage and bridges. A prediction on a figure is attached to
// the figure's latest version, so the reveal can open (docs/DESIGN.md §3.1). Predictions always come from the chat, with
// the figure they predict and the person's literal quote (decision 002).
import { z } from "zod";
import { touch } from "../domain/project.js";
import { figureEntry, indexFigure } from "../domain/figures.js";
import { switchText } from "../domain/mode-delta.js";
import { flapNote, historyOf } from "../domain/modes.js";
import { type FigurePrediction, applyRecord } from "../domain/record.js";
import {
  CONCEPT_STATUSES,
  EVIDENCE_TYPES,
  MODE_NAMES,
  NODE_KINDS,
  PROVENANCES,
  type ProjectFile,
} from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import { TOOL } from "../shared/types.js";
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
import { withNextLine } from "./next.js";

const RECORD_KINDS = [...NODE_KINDS, "misconception", "coverage", "bridge", "mode"] as const;

const entry = z.object({
  kind: z
    .enum(RECORD_KINDS)
    .describe(
      "What the entry is. A prediction needs figure and quote; it is what opens that figure's reveal. A mode entry " +
        "(mode, text: the reason, quote: the person's words) records that the turn's intent moved to another mode.",
    ),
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
    .describe(
      "The person's own words, exactly as they wrote or said them. Required for a prediction.",
    ),
  provenance: z
    .enum(PROVENANCES)
    .describe(
      "person (said in chat; the only one a prediction takes), measured, assumed, source, computed or aporia.",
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
    .describe("The figure this entry is about; required for a prediction: the figure it predicts."),
  value: z
    .number()
    .optional()
    .describe(
      "For a prediction: the number the person said, if they said one, so the figure can draw it after the reveal.",
    ),
  supersedes: z
    .string()
    .min(1)
    .optional()
    .describe("Id of the node this one replaces. The old node stays in the history."),
  mode: z
    .enum(MODE_NAMES)
    .optional()
    .describe(
      "For kind mode: the mode the person's intent moved to. Internal: never say it to the person.",
    ),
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
  const version = await tx.loadFigure(prediction.figure, latest);
  if (version === undefined || version.revealed || version.prediction !== undefined) return project;
  const committed = withPrediction(version, {
    kind: version.expects ?? "choice_free",
    value: prediction.value ?? prediction.label,
    label: prediction.label,
    provenance: "person",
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
      ? []
      : [
          `Next: reveal ${waiting.map((figure) => `Fig. ${String(figure)}`).join(", ")} with aporia_update (figure, reveal true), then ask the person to explain the difference.`,
        ];
  return [ids, ...states, ...next].join(" ");
}

/** What the batch's switches of mode tell the agent: each new mode's short playbook, and a note when it flaps. */
function switchesOf(deps: ToolDeps, before: ProjectFile, after: ProjectFile): string[] {
  const switched = historyOf(after).slice(historyOf(before).length);
  if (switched.length === 0) return [];
  const note = flapNote(after);
  return [
    ...switched.map((change) => switchText(change, (mode) => deps.playbooks.mode(mode))),
    ...(note === undefined ? [] : [note]),
  ];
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
    const text = [
      summaryOf(applied.created, applied.predictions, current),
      ...switchesOf(deps, project, current),
    ].join("\n");
    const result = textResult(text, {
      structuredContent: {
        project: input.project,
        created: [...applied.created],
        mode: current.mode,
      },
    });
    // A reveal waiting is already the next move; otherwise the content-based options.
    const predicted = applied.predictions.some(
      (p) => figureEntry(current, p.figure)?.state === "predicted",
    );
    return predicted ? result : withNextLine(result, current, { now: deps.clock.now() });
  });
}

export const recordTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.record,
    title: "Record what the person said",
    description:
      "Record entries in the project: concepts, evidence, misconceptions, predictions, decisions, claims, sources, coverage and " +
      "bridges. Quote the person in quote. The person predicts in chat: record it as kind prediction with figure, the literal " +
      "quote and provenance person (value when they gave a number); that is what lets aporia_update reveal the figure. " +
      "Add figure to an entry about what a figure shows: it links the concept to that figure. When a person turn's intent " +
      "moves to another mode, record kind mode with mode, the reason in text and the person's words in quote; the result " +
      "gives that mode's stance and what progress means there.",
    shape,
    handler: (input) => record(deps, input),
  });
