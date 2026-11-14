// aporia_recall: the projects the person has, the matches for a query, and the bridges between projects. Bridges are
// offered; a link between projects is confirmed by the person, never assumed.
import { z } from "zod";
import { recall, recallText } from "../domain/recall.js";
import { TOOL } from "../shared/types.js";
import { type ToolDeps, type ToolSpec, defineTool, textResult } from "./context.js";

const shape = {
  query: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe("Words to look for in the nodes of every project."),
  project: z.string().min(1).optional().describe("Limit the matches to one project, by slug."),
} satisfies z.ZodRawShape;

export const recallTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.recall,
    title: "Recall projects",
    description:
      "List the person's Aporia projects, most recent first, with the reviews due in each (offer one only while working in that project). With query, find matching nodes across projects; " +
      "bridges show concepts two projects share, and need the person's confirmation before they are linked.",
    shape,
    handler: async (input) => {
      const projects = await deps.store.loadAll();
      const result = recall(
        projects,
        { query: input.query, project: input.project },
        deps.clock.now(),
      );
      return textResult(recallText(result), { structuredContent: { ...result } });
    },
  });
