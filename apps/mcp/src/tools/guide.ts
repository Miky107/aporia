// aporia_guide: the guide text for one topic (scenes, one representation, illustration, space3d, sandbox, defense, course, stuck).
import { z } from "zod";
import { GUIDE_TOPICS, guideTopic } from "../guide/index.js";
import { TOOL } from "../shared/types.js";
import { ToolFailure, type ToolDeps, type ToolSpec, defineTool, textResult } from "./context.js";

/** Enough for a method bundle or a figure bundle; a larger read is a sign of loading guides the moment does not need. */
const MAX_TOPICS = 6;

const shape = {
  topic: z
    .string()
    .min(1)
    .optional()
    .describe(`One of: ${GUIDE_TOPICS.join(", ")}.`),
  topics: z
    .array(z.string().min(1))
    .min(1)
    .max(MAX_TOPICS)
    .optional()
    .describe("Several topics in one call, returned in order; use instead of repeated calls."),
} satisfies z.ZodRawShape;

export const guideTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.guide,
    title: "Read the guide",
    description:
      "Read a mode playbook (mode.<name>), a scene representation, or the rules of a flow such as defense or stuck. Pass topics to read several at once.",
    shape,
    handler: (input) => {
      const names = [...new Set([...(input.topic ? [input.topic] : []), ...(input.topics ?? [])])];
      if (names.length === 0) throw new ToolFailure("pass topic or topics");
      const texts = names.map((name) => {
        const text = guideTopic(name, deps);
        if (text === undefined)
          throw new ToolFailure(
            `no guide topic "${name}"; the topics are ${GUIDE_TOPICS.join(", ")}`,
          );
        return text;
      });
      return Promise.resolve(textResult(texts.join("\n\n---\n\n")));
    },
  });
