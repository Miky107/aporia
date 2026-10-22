// figure_commit (app only): the person's prediction made on the figure. It is kept as a prediction node with the person-figure
// provenance, and the figure is revealed; the reply carries the truth (docs/DESIGN.md §3.2).
import { z } from "zod";
import { addNode } from "../domain/nodes.js";
import { figureEntry } from "../domain/figures.js";
import { EXPECTS, truthOf } from "../scenes/truth.js";
import { ensureRenderers } from "../scenes/renderers.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import {
  ToolFailure,
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  requireProject,
  textOptionsOf,
  textResult,
} from "./context.js";
import { figureView } from "./figure-view.js";
import { saveFigure, withPrediction } from "./figure-version.js";

const shape = {
  project: z.string().min(1),
  figure: z.number().int().min(1),
  version: z.number().int().min(1),
  prediction: z.object({
    kind: z.enum(EXPECTS),
    value: z.unknown(),
    label: z.string().trim().min(1).max(500),
  }),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** The latest saved version of the figure, when the widget is on it and it has not been revealed yet. */
async function committable(
  tx: StoreTx,
  project: ProjectFile,
  input: Input,
): Promise<FigureVersion> {
  const latest = figureEntry(project, input.figure)?.latest;
  if (latest === undefined)
    throw new ToolFailure(`no figure ${String(input.figure)} in this project`);
  if (input.version !== latest)
    throw new ToolFailure(
      `Fig. ${String(input.figure)} is at v${String(latest)}; reload it and predict again`,
    );
  const version = await tx.loadFigure(input.figure, latest);
  if (version === undefined)
    throw new ToolFailure(`Fig. ${String(input.figure)} has no saved version ${String(latest)}`);
  if (version.revealed) throw new ToolFailure(`Fig. ${String(input.figure)} is already revealed`);
  return version;
}

async function commit(deps: ToolDeps, input: Input): Promise<ToolResult> {
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    const version = await committable(tx, project, input);
    const { label } = input.prediction;
    const node = addNode(
      project,
      { kind: "prediction", text: label, provenance: "person-figure", figure: input.figure },
      now,
    );
    const prediction = {
      kind: input.prediction.kind,
      value: input.prediction.value,
      label,
      provenance: "person-figure" as const,
      at: now,
    };
    const revealed = { ...withPrediction(version, prediction), revealed: true };
    const saved = await saveFigure(tx, node.project, revealed, now);
    const truth = truthOf(version.spec, textOptionsOf(saved));
    return textResult(figureView(deps, saved, revealed).text, {
      structuredContent: { revealed: true, truth },
    });
  });
}

export const figureCommitTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.figureCommit,
    title: "Commit a prediction",
    description: "Commit the person's prediction on a figure and reveal it.",
    shape,
    ui: RESOURCE.figure,
    appOnly: true,
    handler: (input) => commit(deps, input),
  });
