// aporia_record: appends what the person said, or what the graph now knows, to the project: concepts, evidence,
// misconceptions, predictions, decisions, claims, sources and bridges. A prediction on a figure is attached to
// the figure's latest version, so the reveal can open. Predictions always come from the chat, with
// the figure they predict and the person's literal quote (decision 002: the view only draws and never speaks in the chat).
import { isStoppedNow, supportCount, supportStep } from "../domain/attempts.js";
import { z } from "zod";
import { activeFigure, continueProject, setFigureActivity } from "../domain/continuation.js";
import { continuationInput, activityInput } from "./continuation-input.js";
import { touch } from "../domain/project.js";
import { figureEntry, indexFigure } from "../domain/figures.js";
import { switchText } from "../domain/mode-delta.js";
import { flapNote, historyOf } from "../domain/modes.js";
import { type FigurePrediction, applyRecord } from "../domain/record.js";
import {
  CONCEPT_EVENTS,
  CONFIDENCES,
  ERROR_KINDS,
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

const RECORD_KINDS = [...NODE_KINDS, "misconception", "bridge", "mode"] as const;

const entry = z.object({
  kind: z
    .enum(RECORD_KINDS)
    .describe(
      "What the entry is. A prediction needs figure and quote; it is what opens that figure's reveal, and a " +
        "reply with no letters or digits (empty, a bare question mark) is refused as one; judge by meaning whether a reply commits to " +
        "anything and never record one that does not as a prediction. An attempt records the turn at the gate: declined (the person " +
        "does not know or gave nothing to test) or stopped (the person wants to stop), each with the person's quote, hint (provenance " +
        "aporia) or progress. A mode entry " +
        "(mode, text: the reason, quote: the person's words) records that the turn's intent moved to another mode.",
    ),
  text: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .describe(
      "A short paraphrase in the person's language. Preserve their literal words in quote.",
    ),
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
    .describe(
      `For concept or evidence: what happened now (${CONCEPT_EVENTS.join(", ")}); explained is Aporia's explanation, the others need the person's quote. For an attempt: declined, hint, progress or stopped. For a misconception: closed. Otherwise the node's status.`,
    ),
  evidenceType: z
    .enum(EVIDENCE_TYPES)
    .optional()
    .describe("For evidence: interpret, solve, justify or transfer."),
  assistance: z
    .enum(["independent", "guided", "worked", "unknown"])
    .optional()
    .describe(
      "Support used for this attempt; use unknown when it cannot be established. A worked example is not independent learner evidence.",
    ),
  limitations: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .describe("What this observation does not establish, including help or an untested transfer."),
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
  confidence: z
    .enum(CONFIDENCES)
    .optional()
    .describe(
      "For a prediction only: how sure the person said they were (low, medium or high), in their words. Record it only when they stated it; you may ask once in the same turn as the prediction, never as a separate question. It is evidence on the prediction, never a level.",
    ),
  errorKind: z
    .enum(ERROR_KINDS)
    .optional()
    .describe(
      "For a failed prediction or a wrong answer (kind prediction or evidence): slip (knew it, mis-executed), blank (nothing to retrieve), wrong_tool (a real idea applied where it does not fit) or misconception (a wrong model). Only wrong_tool and misconception leave an open misconception, and they need concept.",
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
    .max(50)
    .default([])
    .describe(
      "Meaningful records only; omit for a continuation/activity update. The first invalid entry refuses the batch.",
    ),
  continuation: continuationInput
    .optional()
    .describe(
      "Replace the compact continuation when the task/gap changes or before leaving. Omitted fields clear older guesses; current conversation takes precedence.",
    ),
  figures: activityInput
    .optional()
    .describe("Defer or close an exercise without deleting it, or activate a saved workspace."),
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
  const waiting = figures.filter(
    (figure) =>
      figure === activeFigure(project) && figureEntry(project, figure)?.state === "predicted",
  );
  const next =
    waiting.length === 0 || isStoppedNow(project)
      ? []
      : [
          `Next: reveal ${waiting.map((figure) => `Fig. ${String(figure)}`).join(", ")} with aporia_update (figure, reveal true), then ask the person to explain the difference.`,
        ];
  return [ids, ...states, ...next].join(" ");
}

/** The person stopped, or the batch's attempts reached the support limit: what that changes now. */
function gateOf(entries: Input["entries"], project: ProjectFile): string[] {
  if (isStoppedNow(project))
    return [
      "The person stopped: acknowledge it in one short line and stop. No question, check, nudge or offer this turn.",
    ];
  const figures = [...new Set(entries.filter((e) => e.kind === "attempt").map((e) => e.figure))];
  return figures.flatMap((figure) => supportStep(supportCount(project, figure)) ?? []);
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
  if (input.entries.length === 0 && input.continuation === undefined && !input.figures?.length)
    throw new ToolFailure("record needs entries, continuation or figure activity");
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    const applied = applyRecord(project, input.entries, now);
    let current = touch(applied.project, now);
    try {
      if (input.continuation !== undefined)
        current = continueProject(current, input.continuation, now);
      for (const activity of input.figures ?? []) current = setFigureActivity(current, activity);
    } catch (error) {
      throw new ToolFailure(error instanceof Error ? error.message : "invalid continuation");
    }
    for (const prediction of applied.predictions)
      current = await attachPrediction(tx, current, prediction, now);
    await tx.save(current);
    const text = [
      summaryOf(applied.created, applied.predictions, current),
      ...gateOf(input.entries, current),
      ...switchesOf(deps, project, current),
    ].join("\n");
    const result = textResult(text, {
      structuredContent: {
        project: input.project,
        created: [...applied.created],
        mode: current.mode,
        ...(current.continuation === undefined ? {} : { continuation: current.continuation }),
      },
    });
    // A reveal waiting is already the next move; otherwise the content-based options.
    const predicted = applied.predictions.some(
      (p) =>
        p.figure === activeFigure(current) && figureEntry(current, p.figure)?.state === "predicted",
    );
    return predicted ? result : withNextLine(result, current, { now: deps.clock.now() });
  });
}

export const recordTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.record,
    title: "Record what the person said",
    description:
      "Record entries in the project: concepts, evidence, misconceptions, predictions, decisions, claims, sources and " +
      "bridges, plus compact continuation and figure activity. Do not record every message. Quote the person in quote. The person predicts in chat: record it as kind prediction with figure, the literal " +
      "quote and provenance person (value when they gave a number); that is what lets aporia_update reveal the figure. " +
      "Add figure to an entry about what a figure shows: it links the concept to that figure. When a person turn's intent " +
      "moves to another mode, record kind mode with mode, the reason in text and the person's words in quote; the result " +
      "gives that mode's stance and what progress means there.",
    shape,
    handler: (input) => record(deps, input),
  });
