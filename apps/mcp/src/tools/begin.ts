// aporia_begin: starts a project, or reopens one, and returns the playbook of its mode with what is already known. For a
// language other than English it also returns the English catalog to translate once (`translate`).
import { z } from "zod";
import { needsTranslation, isLocaleTag, translateRequest } from "../domain/localization.js";
import { createProject } from "../domain/project.js";
import { projectText } from "../domain/snapshot.js";
import { uniqueSlug } from "../domain/slug.js";
import { MODE_NAMES, type Mode, type ProjectFile } from "../domain/types.js";
import { ENGLISH_CATALOG } from "../scenes/catalogs.js";
import { TOOL } from "../shared/types.js";
import {
  ToolFailure,
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  localizationOf,
  requireProject,
  textResult,
} from "./context.js";

const DEFAULT_LOCALE = "en";

const shape = {
  goal: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .describe(
      "What the person wants to learn, decide or build, in their own words. Required to start a project.",
    ),
  mode: z
    .enum(MODE_NAMES)
    .optional()
    .describe("learn (default), discover, create, build or diagnose."),
  project: z
    .string()
    .min(1)
    .optional()
    .describe("Slug of an existing project to reopen, as aporia_recall lists it."),
  locale: z
    .string()
    .min(2)
    .max(35)
    .optional()
    .describe("BCP-47 tag of the person's language, such as es-MX, pt or ja. Default en."),
} satisfies z.ZodRawShape;

const checkLocale = (locale: string | undefined): string => {
  const tag = locale ?? DEFAULT_LOCALE;
  if (!isLocaleTag(tag))
    throw new ToolFailure(
      `"${tag}" is not a BCP-47 language tag; use a form such as es-MX, pt or ja`,
    );
  return tag;
};

/** The text the model reads back: the header, the mode's playbook, the project so far and the translation request. */
function briefing(deps: ToolDeps, project: ProjectFile, created: boolean): ToolResult {
  const { locale, messages } = project.localization;
  const translate =
    needsTranslation(locale) && messages === undefined
      ? translateRequest(locale, ENGLISH_CATALOG)
      : undefined;
  const header = `${created ? "Started" : "Reopened"} project ${project.slug} (${project.mode}).`;
  const parts = [header, deps.playbooks.mode(project.mode), projectText(project, "map")];
  if (translate !== undefined) {
    parts.push(`Translation needed once, before the first figure: ${JSON.stringify(translate)}`);
  }
  return textResult(parts.join("\n\n"), {
    structuredContent: {
      project: project.slug,
      mode: project.mode,
      created,
      localization: localizationOf(project),
      ...(translate === undefined ? {} : { translate }),
    },
  });
}

/** A changed language drops the translations of the old one, so the new one is requested again. */
function applyChanges(
  project: ProjectFile,
  change: { readonly locale?: string | undefined; readonly mode?: Mode | undefined },
  now: string,
): ProjectFile {
  const { locale = project.localization.locale, mode = project.mode } = change;
  if (locale === project.localization.locale && mode === project.mode) return project;
  const localization = locale === project.localization.locale ? project.localization : { locale };
  return { ...project, mode, localization, updatedAt: now };
}

async function start(
  deps: ToolDeps,
  goal: string,
  mode: Mode,
  locale: string,
): Promise<ToolResult> {
  const now = deps.clock.now().toISOString();
  const slug = uniqueSlug(goal, new Set(await deps.store.slugs()));
  const project = createProject({ slug, goal, mode, locale }, now);
  await deps.store.transact(slug, async (tx) => {
    if ((await tx.load()) !== undefined)
      throw new ToolFailure(`project "${slug}" was created meanwhile; call aporia_begin again`);
    await tx.save(project);
  });
  return briefing(deps, project, true);
}

async function reopen(
  deps: ToolDeps,
  slug: string,
  input: z.infer<z.ZodObject<typeof shape>>,
): Promise<ToolResult> {
  const locale = input.locale === undefined ? undefined : checkLocale(input.locale);
  const now = deps.clock.now().toISOString();
  return deps.store.transact(slug, async (tx) => {
    const current = requireProject(await tx.load(), slug);
    const next = applyChanges(current, { locale, mode: input.mode }, now);
    if (next !== current) await tx.save(next);
    return briefing(deps, next, false);
  });
}

export const beginTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.begin,
    title: "Begin or reopen a project",
    description:
      "Start an Aporia project for a goal, or reopen one with project. Returns the playbook for its mode, what is already known, " +
      "and any reviews due. Call it first in any conversation about learning, deciding or building. Pass locale when the person " +
      "writes in another language.",
    shape,
    handler: async (input) => {
      if (input.project !== undefined) return reopen(deps, input.project, input);
      if (input.goal === undefined) {
        throw new ToolFailure(
          "aporia_begin needs goal to start a project, or project to reopen one",
        );
      }
      return start(deps, input.goal, input.mode ?? "learn", checkLocale(input.locale));
    },
  });
