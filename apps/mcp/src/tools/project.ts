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
} from "./context.js";

const shape = {
  project: z.string().min(1).describe("Slug of the project."),
  view: z
    .enum(PROJECT_VIEWS)
    .optional()
    .describe("map (default), hypotheses, claims, decisions, objections or coverage."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

async function projectResult(deps: ToolDeps, input: Input): Promise<ToolResult> {
  const project = requireProject(await deps.store.load(input.project), input.project);
  return textResult(projectText(project, input.view ?? "map"));
}

export const projectTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.project,
    title: "Show the project",
    description:
      "Read a project as text: its goal, concepts with their status, open questions, figures and reviews due, in one view " +
      "(map, hypotheses, claims, decisions, objections or coverage). Nothing is shown to the person: tell them their progress, " +
      "next review and open decisions in a few words when it helps.",
    shape,
    handler: (input) => projectResult(deps, input),
  });
