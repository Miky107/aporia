// The guidance every host gets: the description, the overview, the start step, the tool table and the rules. The Skill
// (build-skill.ts) and the host instruction files (build-hosts.ts) both read it, so they cannot say different things.
import { TOOL } from "../src/shared/types.js";

export const DESCRIPTION =
  "Helps a person learn, discover, create, build or diagnose by predicting before seeing, using the Aporia tools. " +
  "Use it when someone wants to understand something, test an idea, or work through a problem step by step. Starts with aporia_begin.";

export const OVERVIEW =
  "Aporia works through a goal: the person predicts in the chat, the figure shows the answer, and the project keeps the " +
  "reasoning. The figure only draws; the question, the answer, the explanation and the progress are yours, in the chat.";

export const START =
  `Call \`${TOOL.begin}\` with the person's goal (and \`locale\` when they write in another language), then follow the playbook ` +
  "it returns for the mode.";

/** The model-facing tools, with what each is for. The app-only figure_state is the view's and is not listed. */
export const TOOLS: readonly (readonly [string, string])[] = [
  [TOOL.begin, "Start or reopen a project; returns the playbook for its mode. Call it first."],
  [TOOL.guide, "Read the guide for one topic: a scene representation or a flow."],
  [
    TOOL.show,
    "Open a NEW figure card (a spec or a library scene), without its answer while it has a question.",
  ],
  [
    TOOL.update,
    "Change the figure already on screen, in place: reveal it once the prediction is recorded, step a tour (set), highlight (focus), or patch it into a new version.",
  ],
  [
    TOOL.record,
    "Record what the person said: concepts, evidence, claims, decisions, and predictions (figure and literal quote required).",
  ],
  [TOOL.project, "Read the project as text, to tell the person their progress in words."],
  [TOOL.recall, "List projects and find matching nodes across them."],
];

export const RULES = [
  "Predict before seeing: show the figure without its answer, ask its question in the chat, record the person's reply with their literal quote, then reveal it with aporia_update.",
  "One live figure: aporia_show only for a new figure; reveal, tour steps (set), highlights (focus) and new versions (patch) of a figure on screen go through aporia_update, which changes the card in place. Never call aporia_show again for them.",
  "Never state a figure's truth or readings before the person's prediction is recorded.",
  "The figure never asks or explains: after the reveal, ask the person to explain the difference, without verdicts.",
  "Record in the person's own words, quoted, with the provenance the entry really has.",
  "Before each turn, throughout the session, ask whether the question or the answer involves something better seen than said: a mechanism, a process or its stages, a structure or relation, a quantity changing with another, a shape, data to compare, a place in code or text. If yes, make a figure act (a new figure, an aporia_update patch, or an aporia_update set or focus step); if not (a definition, a clarification, organizing the work, feelings, a yes or no, a review, urgency, a person who prefers to talk), answer in words. The first figure does not cover later turns.",
  "For a new figure, check the library in aporia_guide topic scenes and use aporia_show scene=<id> when one fits; otherwise compose the simplest spec from the guide's example for that representation. If aporia_show refuses a spec, fix the listed paths and retry, up to 3 times, before falling back to words. Never paste spec code to the person.",
  "Record every answer that carries understanding with aporia_record, and add figure when it is about one. A 'Next, if it fits' line in a tool result lists open options, not orders.",
  "Compose figures in silence: never narrate their preparation, retries, validation errors or spec details to the person. They see only the figure and your normal turn. If every retry fails, say in one sentence that the figure could not be shown and continue in words.",
  "Reply in the person's language. The server's text is English; say it in theirs.",
];

export const toolTable = (): string[] => [
  "| Tool | Use it to |",
  "| --- | --- |",
  ...TOOLS.map(([name, use]) => `| \`${name}\` | ${use} |`),
];
