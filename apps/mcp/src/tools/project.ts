// aporia_project: the project as text (one view of it), and the translations the model sends once for a language that is
// not English. Translations are checked against the English catalog and stored with the project in one write.
import { z } from "zod";
import { touch } from "../domain/project.js";
import { needsTranslation, translationProblems } from "../domain/localization.js";
import { PROJECT_VIEWS, projectText, snapshotOf } from "../domain/snapshot.js";
import type { ProjectFile } from "../domain/types.js";
import { ENGLISH_CATALOG } from "../scenes/catalogs.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import {
  ToolFailure,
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
  messages: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      "Translations of the English catalog by key, sent once per language. Replaces earlier translations.",
    ),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** The translations checked against the catalog, then stored with the project's language. */
function withMessages(
  project: ProjectFile,
  messages: Readonly<Record<string, unknown>>,
  now: string,
): ProjectFile {
  const { locale } = project.localization;
  if (!needsTranslation(locale))
    throw new ToolFailure(
      `the project is in English (${locale}); messages are for other languages`,
    );
  const problems = translationProblems(messages, ENGLISH_CATALOG);
  if (problems.length > 0) {
    throw new ToolFailure(
      `these translations do not match the catalog; fix them and send again:\n${problems.join("\n")}`,
    );
  }
  const stored = Object.fromEntries(
    Object.entries(messages).map(([key, value]) => [key, String(value)]),
  );
  return touch({ ...project, localization: { locale, messages: stored } }, now);
}

async function projectResult(deps: ToolDeps, input: Input): Promise<ToolResult> {
  const now = deps.clock.now().toISOString();
  const view = input.view ?? "map";
  return deps.store.transact(input.project, async (tx) => {
    const found = requireProject(await tx.load(), input.project);
    const project = input.messages === undefined ? found : withMessages(found, input.messages, now);
    if (project !== found) await tx.save(project);
    const note =
      input.messages === undefined
        ? ""
        : `\n\nTranslations saved: ${String(Object.keys(input.messages).length)} keys.`;
    return textResult(`${projectText(project, view)}${note}`, {
      structuredContent: { ...snapshotOf(project, view) },
    });
  });
}

export const projectTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.project,
    title: "Show the project",
    description:
      "Show a project: its goal, concepts, open questions, figures and reviews due, in one view (map, hypotheses, claims, " +
      "decisions, objections or coverage). Send messages once, when aporia_begin asks for a translation.",
    shape,
    ui: RESOURCE.project,
    handler: (input) => projectResult(deps, input),
  });
