// aporia_guide: the guide text for one topic (scenes, one representation, illustration, space3d, sandbox, defense, course, stuck).
import { z } from "zod";
import { GUIDE_TOPICS, guideTopic } from "../guide/index.js";
import { TOOL } from "../shared/types.js";
import { ToolFailure, type ToolDeps, type ToolSpec, defineTool, textResult } from "./context.js";

const shape = {
  topic: z
    .string()
    .min(1)
    .describe(`One of: ${GUIDE_TOPICS.join(", ")}.`),
} satisfies z.ZodRawShape;

export const guideTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.guide,
    title: "Read the guide",
    description:
      "Read the guide for one topic: how to choose a scene representation, or the rules of a flow such as defense or stuck.",
    shape,
    handler: (input) => {
      const text = guideTopic(input.topic, deps);
      if (text === undefined)
        throw new ToolFailure(
          `no guide topic "${input.topic}"; the topics are ${GUIDE_TOPICS.join(", ")}`,
        );
      return Promise.resolve(textResult(text));
    },
  });
