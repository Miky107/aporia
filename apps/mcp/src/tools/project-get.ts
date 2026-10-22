// project_get (app only): the project's snapshot for the project widget and the studio rail. Read-only; the model never calls it.
import { z } from "zod";
import { PROJECT_VIEWS, projectText, snapshotOf } from "../domain/snapshot.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import { type ToolDeps, type ToolSpec, defineTool, requireProject, textResult } from "./context.js";

const shape = {
  project: z.string().min(1).describe("Slug of the project."),
  view: z
    .enum(PROJECT_VIEWS)
    .optional()
    .describe("map (default), hypotheses, claims, decisions, objections or coverage."),
} satisfies z.ZodRawShape;

export const projectGetTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.projectGet,
    title: "Project snapshot",
    description: "The project's snapshot for the widgets.",
    shape,
    ui: RESOURCE.project,
    appOnly: true,
    handler: async (input) => {
      const project = requireProject(await deps.store.load(input.project), input.project);
      const view = input.view ?? "map";
      return textResult(projectText(project, view), {
        structuredContent: { ...snapshotOf(project, view) },
      });
    },
  });
