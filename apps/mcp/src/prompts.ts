// The MCP prompts: one per mode and one per flow, so a host can offer them as commands. Each names its mode or flow and the
// first tool to call; working state comes from begin and detailed procedures are retrieved on demand.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { MODE_NAMES, type Mode } from "./domain/types.js";
import { FLOWS, type Flow } from "./guide/playbooks.js";
import { TOOL } from "./shared/types.js";

interface PromptText {
  readonly title: string;
  readonly description: string;
}

const MODE_TEXT: Record<Mode, PromptText> = {
  learn: {
    title: "Aporia learn mode",
    description:
      "Understand and use an idea through explanations, visible evidence and relevant attempts.",
  },
  discover: {
    title: "Aporia discover mode",
    description: "Find the question worth asking; separate observation, hypothesis and conclusion.",
  },
  create: {
    title: "Aporia create mode",
    description: "Turn an intuition into your own work, protecting the person's intent.",
  },
  build: {
    title: "Aporia build mode",
    description: "Design something that works, checked against its requirements.",
  },
  diagnose: {
    title: "Aporia diagnose mode",
    description: "Find out why something happens and what to do; test the cheapest check first.",
  },
};

const FLOW_TEXT: Record<Flow, PromptText> = {
  course: {
    title: "Aporia course flow",
    description:
      "Inside an Aporia project, work through a course or book, marking each section as covered.",
  },
  stuck: {
    title: "Aporia stuck flow",
    description: "Two attempts without progress, or frustration: climb the help ladder.",
  },
  explanation: {
    title: "Aporia explanation flow",
    description:
      "Explain at the requested depth; keep guided dialogue or respect a self-contained answer.",
  },
  review: {
    title: "Aporia review flow",
    description:
      "Inside an Aporia project, recall a concept due for review, with a visual scaffold if requested.",
  },
  defense: {
    title: "Aporia defense flow",
    description: "The person thinks it is finished: answer objections tied to evidence.",
  },
  urgency: {
    title: "Aporia urgency flow",
    description:
      "A real risk to health or safety: direct information and referral, no questions first.",
  },
};

const GOAL = z.object({
  goal: z
    .string()
    .trim()
    .max(500)
    .optional()
    .describe("What the person wants to achieve, in their own words."),
});

const goalOf = (goal: string | undefined): string =>
  goal === undefined || goal === "" ? "the goal the person states" : `"${goal}"`;

const modeMessage = (mode: Mode, goal: string | undefined): string =>
  `Use Aporia for ${goalOf(goal)}. Call ${TOOL.begin} with the existing project when continuing its outcome; use a new goal only for an independent purpose. Pass mode "${mode}" and the locale matching the ` +
  `person's preferred response language, read the working context, and consult ${TOOL.guide} topic "mode.${mode}" when its detailed method is needed.`;

const flowMessage = (flow: Flow, goal: string | undefined): string =>
  flow === "urgency"
    ? `Give immediate protective guidance first; do not delay for tools, predictions or project setup. Consult ${TOOL.guide} topic "urgency" when it does not delay help. Record nothing during the emergency.`
    : `Apply the Aporia ${flow} flow for ${goalOf(goal)}. Call ${TOOL.begin} with the existing project for continuing work, using a new goal only for an independent purpose and keeping the mode the project already has, ` +
      `then call ${TOOL.guide} with topic "${flow}" and follow it.`;

interface PromptSpec extends PromptText {
  readonly name: string;
  readonly message: (goal: string | undefined) => string;
}

/** Every mode and every flow, in the order the playbooks list them. */
export const PROMPTS: readonly PromptSpec[] = [
  ...MODE_NAMES.map((mode) => ({
    name: mode,
    ...MODE_TEXT[mode],
    message: (goal: string | undefined) => modeMessage(mode, goal),
  })),
  ...FLOWS.map((flow) => ({
    name: flow,
    ...FLOW_TEXT[flow],
    message: (goal: string | undefined) => flowMessage(flow, goal),
  })),
];

/** Registers the prompts on the server; each takes an optional goal and returns one user message. */
export function registerPrompts(server: McpServer): void {
  for (const prompt of PROMPTS) {
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description, argsSchema: GOAL },
      ({ goal }) => ({
        messages: [{ role: "user", content: { type: "text", text: prompt.message(goal) } }],
      }),
    );
  }
}
