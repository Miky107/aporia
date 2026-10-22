// The guidance every host gets: the description, the overview, the start step, the tool table and the rules. The Skill
// (build-skill.ts) and the host instruction files (build-hosts.ts) both read it, so they cannot say different things.
import { TOOL } from "../src/shared/types.js";

export const DESCRIPTION =
  "Helps a person learn, discover, create, build or diagnose by predicting before seeing, using the Aporia tools. " +
  "Use it when someone wants to understand something, test an idea, or work through a problem step by step. Starts with aporia_begin.";

export const OVERVIEW =
  "Aporia works through a goal: the person predicts, the figure shows the answer, and the project keeps the reasoning.";

export const START =
  `Call \`${TOOL.begin}\` with the person's goal (and \`locale\` when they write in another language), then follow the playbook ` +
  "it returns for the mode.";

/** The model-facing tools, with what each is for. The app-only tools are the widgets' and are not listed. */
export const TOOLS: readonly (readonly [string, string])[] = [
  [TOOL.begin, "Start or reopen a project; returns the playbook for its mode. Call it first."],
  [TOOL.guide, "Read the guide for one topic: a scene representation or a flow."],
  [TOOL.show, "Show a figure. Its question comes first; the truth waits for the prediction."],
  [TOOL.record, "Record what the person said: concepts, evidence, predictions, claims, decisions."],
  [TOOL.project, "Read the project as text, and send translations once for a non-English locale."],
  [TOOL.recall, "List projects and find matching nodes across them."],
];

export const RULES = [
  "Predict before seeing: a figure with a question is shown without its answer.",
  "Never state a figure's truth or readings before the person has committed a prediction.",
  "Record in the person's own words, quoted, with the provenance the entry really has.",
  "Reply in the person's language. The server's text is English; translate it, keep every {placeholder}.",
];

export const toolTable = (): string[] => [
  "| Tool | Use it to |",
  "| --- | --- |",
  ...TOOLS.map(([name, use]) => `| \`${name}\` | ${use} |`),
];
