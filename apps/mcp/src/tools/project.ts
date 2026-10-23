import { reviewMetadata } from "./figure-review.js";
import { figureView } from "./figure-view.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { liveShown } from "./figure-live.js";
// aporia_project: the project as text (one view of it), which the agent tells the person in words (decision 002: there is
// no project view).
import { z } from "zod";
import { PROJECT_VIEWS, projectText } from "../domain/snapshot.js";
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
    .describe("map (default), hypotheses, claims, decisions, objections or coverage."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

async function projectResult(deps: ToolDeps, input: Input): Promise<ToolResult> {
  const project = requireProject(await deps.store.load(input.project), input.project);
  if (input.figure !== undefined) {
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
  if (input.version !== undefined) throw new ToolFailure("version requires figure");
  return textResult(projectText(project, input.view ?? "map"));
}

export const projectTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.project,
    title: "Show the project",
    description:
      "With figure, read its saved spec, trail and live state for reuse or editing across conversations. Otherwise read a project as text: its goal, concepts with their status, open questions, figures and reviews due, in one view " +
      "(map, hypotheses, claims, decisions, objections or coverage). Nothing is shown to the person: tell them their progress, " +
      "next review and open decisions in a few words when it helps.",
    shape,
    handler: (input) => projectResult(deps, input),
  });
