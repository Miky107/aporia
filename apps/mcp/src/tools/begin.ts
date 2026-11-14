// aporia_begin: open/reopen with compact working context and on-demand guides. Locale is the person's language;
// it drives numeric formatting and authored content, without shipping language-specific translations.
import { LEARNING_HANDOFF } from "../guide/continuity.js";
import { runtimeIdentity, guidanceCompatibility } from "../guide/runtime.js";
import { z } from "zod";
import { nextLine } from "../domain/nudges.js";
import { nextLive } from "../domain/figures.js";
import { isLocaleTag, localize, type LocalizationChange } from "../domain/localization.js";
import { inferenceText, inferMode } from "../domain/mode-signals.js";
import { switchMode } from "../domain/modes.js";
import { createProject } from "../domain/project.js";
import { projectText } from "../domain/snapshot.js";
import { projectBriefing } from "../domain/briefing.js";
import { uniqueSlug } from "../domain/slug.js";
import { MODE_NAMES, type Mode, type ProjectFile } from "../domain/types.js";
import { TOOL } from "../shared/types.js";
import {
  ToolFailure,
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  requireProject,
  textResult,
} from "./context.js";

const DEFAULT_LOCALE = "en";

const shape = {
  messages: z
    .record(z.string().regex(/^[A-Za-z][\w.-]{0,80}$/), z.string().min(1).max(500))
    .refine((entries) => Object.keys(entries).length <= 200)
    .optional()
    .describe(
      "UI translations for the current locale, merged once per project. Read guide topic localization for stable keys and required placeholders. Include only controls the figure uses; English is the fallback for missing keys.",
    ),
  detail: z
    .enum(["summary", "full"])
    .optional()
    .describe(
      "summary (default): working context and a route to the mode guide; full: include the full project map and playbook. History remains available through aporia_project.",
    ),
  guidanceRevision: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .optional()
    .describe(
      "Revision printed in the loaded Aporia skill. Client-reported, not installation proof; omit when unavailable.",
    ),
  goal: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .optional()
    .describe(
      "The intended outcome in the person's words. Required for an independent new project; a new source serving the active outcome should reuse project instead.",
    ),
  mode: z
    .enum(MODE_NAMES)
    .optional()
    .describe(
      "learn, discover, create, build or diagnose, inferred from the goal by the Skill's signals. Without it the " +
        "server infers it from the goal's words and says which signal it used.",
    ),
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
    .describe(
      "BCP-47 tag of the person's language, such as es-MX, pt or ja. New projects default to en; reopening preserves the stored locale unless provided.",
    ),
} satisfies z.ZodRawShape;

const checkLocale = (locale: string | undefined): string => {
  const tag = locale ?? DEFAULT_LOCALE;
  if (!isLocaleTag(tag))
    throw new ToolFailure(
      `"${tag}" is not a BCP-47 language tag; use a form such as es-MX, pt or ja`,
    );
  return tag;
};

/** How a new project got its mode: the agent's choice, or the signal the server read in the goal. */
interface ModeChoice {
  readonly mode: Mode;
  readonly reason: string;
  /** The sentence the briefing adds when the server inferred the mode. */
  readonly note?: string;
}

const MODE_CHECK =
  "Modes are internal: never name them to the person or ask which one. At every person turn, check whether its intent " +
  "still fits; when it moves, record kind mode with aporia_record.";

/** The mode the agent passed, or the one the goal's words point to. */
function chooseMode(goal: string, mode: Mode | undefined): ModeChoice {
  if (mode !== undefined) return { mode, reason: "chosen by the agent from the goal" };
  const inferred = inferMode(goal);
  const note = inferenceText(inferred);
  return { mode: inferred.mode, reason: note, note };
}

function briefingDetails(
  deps: ToolDeps,
  project: ProjectFile,
  detail: Opening["detail"],
): string[] {
  const mode = deps.playbooks.mode(project.mode);
  if (detail === "full") return [projectText(project, "map"), mode];
  return [
    projectBriefing(project),
    `${mode.split("\n## ")[0] ?? ""}\n\nFor the method read aporia_guide topics ["mode.${project.mode}", "moves"] in one call. Leave ladder for a stuck person and authoring, design and inspection for when you compose a figure; do not reload guides already in context at this revision.`,
  ];
}

const workingContext = (
  project: ProjectFile,
  detail: Opening["detail"],
): Record<string, unknown> => ({
  goal: project.goal,
  detail: detail ?? "summary",
  guide: `mode.${project.mode}`,
  ...(project.continuation === undefined ? {} : { continuation: project.continuation }),
});

/** A compact working briefing by default; full history and guides remain retrievable. */
function briefing(deps: ToolDeps, project: ProjectFile, opening: Opening): ToolResult {
  const { created, note } = opening;
  const runtime = deps.runtime ?? runtimeIdentity();
  const compatibility = guidanceCompatibility(runtime, opening.guidanceRevision);
  const header = `${created ? "Started" : "Reopened"} project ${project.slug} (${project.mode}).`;
  const next = nextLine(project, { now: deps.clock.now() });
  const parts = [
    [header, ...(note === undefined ? [] : [note]), MODE_CHECK].join(" "),
    `Runtime: Aporia ${runtime.serverVersion}; guidance ${runtime.guidanceRevision}. ${compatibility.recovery}`,
    ...(project.modeHistory?.at(-1)?.provisional === true
      ? [
          "The mode inferred on reopen is provisional. Confirm the current intent with a mode record containing the actual reason and the person's quoted words.",
        ]
      : []),
    ...briefingDetails(deps, project, opening.detail),
    ...(project.mode === "learn" ? [LEARNING_HANDOFF] : []),
    ...(next === undefined ? [] : [next]),
  ];
  return textResult(parts.join("\n\n"), {
    structuredContent: {
      ...runtime,
      guidanceCompatibility: compatibility,
      project: project.slug,
      mode: project.mode,
      created,
      ...workingContext(project, opening.detail),
      ...(note === undefined ? {} : { inferred: true }),
      locale: project.localization.locale,
    },
  });
}

interface Opening {
  readonly detail?: "summary" | "full" | undefined;
  readonly guidanceRevision?: string | undefined;
  readonly created: boolean;
  readonly note?: string | undefined;
}

/** A changed language or mode is saved; old stored translations are dropped with the language. */
function applyChanges(
  project: ProjectFile,
  change: LocalizationChange & { readonly mode?: Mode | undefined },
  now: string,
): ProjectFile {
  const { mode = project.mode } = change;
  const localization = localize(project.localization, change);
  if (localization === project.localization && mode === project.mode) return project;
  const switched = switchMode(
    project,
    { mode, reason: "the agent reopened it in this mode", provisional: true },
    now,
  );
  const figures =
    localization === project.localization
      ? switched.figures
      : switched.figures.map((figure) => ({ ...figure, live: nextLive(figure.live, {}) }));
  return { ...switched, figures, localization, updatedAt: now };
}

async function start(
  deps: ToolDeps,
  goal: string,
  choice: ModeChoice,
  context: {
    locale: string;
    messages?: Readonly<Record<string, string>> | undefined;
    revision?: string | undefined;
    detail?: "summary" | "full" | undefined;
  },
): Promise<ToolResult> {
  const now = deps.clock.now().toISOString();
  const slug = uniqueSlug(goal, new Set(await deps.store.slugs()));
  const { mode, reason: modeReason } = choice;
  const created = createProject({ slug, goal, mode, locale: context.locale, modeReason }, now);
  const project = { ...created, localization: localize(created.localization, context) };
  await deps.store.transact(slug, async (tx) => {
    if ((await tx.load()) !== undefined)
      throw new ToolFailure(`project "${slug}" was created meanwhile; call aporia_begin again`);
    await tx.save(project);
  });
  return briefing(deps, project, {
    created: true,
    note: choice.note,
    guidanceRevision: context.revision,
    detail: context.detail,
  });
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
    const next = applyChanges(current, { locale, messages: input.messages, mode: input.mode }, now);
    if (next !== current) await tx.save(next);
    return briefing(deps, next, {
      created: false,
      guidanceRevision: input.guidanceRevision,
      detail: input.detail,
    });
  });
}

export const beginTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.begin,
    title: "Begin or reopen a project",
    description:
      'Call first, before answering, when the person signals confusion or asks for depth or a visual about one thing ("I don\'t get why…", "explícame con un dibujo"): starts or reopens an Aporia project with interactive figures. Not for plain lookups, routine coding or reminders. Returns runtime identity, compact working context, the mode\'s purpose and a guide topic; detail=full includes the full map and playbook. Read detailed guides only when relevant. Pass locale matching the person\'s preferred response language, including English; ' +
      "reopen the same project with a new locale when that preference changes.",
    shape,
    handler: async (input) => {
      if (input.project !== undefined) return reopen(deps, input.project, input);
      if (input.goal === undefined) {
        throw new ToolFailure(
          "aporia_begin needs goal to start a project, or project to reopen one",
        );
      }
      const choice = chooseMode(input.goal, input.mode);
      return start(deps, input.goal, choice, {
        locale: checkLocale(input.locale),
        messages: input.messages,
        revision: input.guidanceRevision,
        detail: input.detail,
      });
    },
  });
