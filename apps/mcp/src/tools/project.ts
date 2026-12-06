import type { ProjectFile } from "../domain/types.js";
import { reviewMetadata } from "./figure-review.js";
import { figureView } from "./figure-view.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { liveShown } from "./figure-live.js";
// aporia_project: the project as text (one view of it), which the agent tells the person in words (decision 002: the view only draws and never speaks in the chat,
// so there is no project view).
import { z } from "zod";
import { PROJECT_VIEWS, projectText, nodePage } from "../domain/snapshot.js";
import { TOOL } from "../shared/types.js";
import {
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  requireProject,
  textResult,
  ToolFailure,
} from "./context.js";

const shape = {
  before: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Read records older than this node id; use pagination.nextBefore from the previous page. Stable when new records are appended.",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .describe(
      "Maximum records, default 30. Use a focused view and a smaller limit for compact retrieval.",
    ),
  includeSuperseded: z
    .boolean()
    .optional()
    .describe(
      "Include replaced records for provenance/history inspection; false by default. Not current evidence.",
    ),
  figure: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      "Read this saved figure source for editing in this or a later conversation; returns spec, trail and live state. Never paste its source to the person.",
    ),
  version: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Saved figure version; latest by default. Requires figure."),
  project: z.string().min(1).describe("Slug of the project."),
  view: z
    .enum(PROJECT_VIEWS)
    .optional()
    .describe("map (default), hypotheses, claims, decisions or objections."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

function checkFigureInput(input: Input): void {
  if (
    input.before !== undefined ||
    input.limit !== undefined ||
    input.includeSuperseded !== undefined
  )
    throw new ToolFailure("record pagination cannot be combined with figure source retrieval");
}

async function figureSource(
  deps: ToolDeps,
  project: ProjectFile,
  input: Input & { figure: number },
): Promise<ToolResult> {
  checkFigureInput(input);
  const entry = project.figures.find((f) => f.figure === input.figure);
  if (entry === undefined) throw new ToolFailure("no such saved figure");
  const number = input.version ?? entry.latest;
  const saved = await deps.store.loadFigure(project.slug, input.figure, number);
  if (saved === undefined) throw new ToolFailure("no such saved figure version");
  const live = number === entry.latest ? entry.live : saved.live;
  await ensureRenderers();
  const view = figureView(deps, project, saved, liveShown(project, saved));
  return textResult(
    `Fig. ${String(saved.figure)} · v${String(saved.version)} · ${saved.title}. Source for editing; preview the revised spec, then apply aporia_update patch.`,
    {
      structuredContent: {
        project: project.slug,
        figure: saved.figure,
        version: saved.version,
        spec: saved.spec,
        ...reviewMetadata(saved, project.localization.locale),
        trail: saved.trail,
        readouts: view.structured.readouts ?? [],
        revealed: saved.revealed,
        ...(live === undefined ? {} : { live }),
      },
    },
  );
}

function recordsResult(project: ProjectFile, input: Input): ToolResult {
  if (input.version !== undefined) throw new ToolFailure("version requires figure");
  if (input.before !== undefined && !project.nodes.some((node) => node.id === input.before))
    throw new ToolFailure("unknown before node; use pagination.nextBefore from this project");
  const view = input.view ?? "map";
  const page = nodePage(project, view, input);
  return textResult(projectText(project, view, page), {
    structuredContent: {
      project: project.slug,
      view,
      includeSuperseded: input.includeSuperseded ?? false,
      pagination: {
        total: page.total,
        shown: page.nodes.length,
        nextBefore: page.nextBefore ?? null,
      },
    },
  });
}

async function projectResult(deps: ToolDeps, input: Input): Promise<ToolResult> {
  const project = requireProject(await deps.store.load(input.project), input.project);
  if (input.figure !== undefined)
    return figureSource(deps, project, { ...input, figure: input.figure });
  return recordsResult(project, input);
}

export const projectTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.project,
    title: "Show the project",
    description:
      "With figure, read its saved spec, trail and live state for reuse or editing across conversations. Otherwise read a project as text: its goal, what happened to each concept with its record ids, open questions and figures, in one view " +
      "(map, hypotheses, claims, decisions or objections). Nothing is shown to the person: tell them what is open " +
      "and what was decided in a few words when it helps; cite record ids for any statement about what they did. Focused views return record pages; use pagination.nextBefore to read older records, and includeSuperseded only for historical provenance.",
    shape,
    handler: (input) => projectResult(deps, input),
  });
