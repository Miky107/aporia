// aporia_show: shows a new figure (a spec or a library scene), a saved figure, a patch of it as a new version, or reveals it
// once the person's prediction is recorded. `set` and `focus` show it in a state the agent narrates (a tour step); the view
// only draws. The model reads the short text; the widget reads _meta.
import { requireStageResources } from "./stage-resources.js";
import { reviewedVersion, reviewInput } from "./figure-review.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { compatibleLive } from "../scenes/continuity.js";
import { withLive } from "../domain/figures.js";
import { figureEntry, nextFigure, stateOf } from "../domain/figures.js";
import { checkSpec, patchedVersion } from "./figure-patch.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import type { LibraryScene } from "../scenes/library.js";
import { setProblems } from "../scenes/display-state.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { questionOf } from "../scenes/truth.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import {
  type ToolDeps,
  type ToolResult,
  ToolFailure,
  type ToolSpec,
  defineTool,
  requireProject,
} from "./context.js";
import { figureResult, type Shown } from "./figure-view.js";
import { firstVersion, revealed, saveFigure, withDisplay } from "./figure-version.js";
import { liveShown, saveLive } from "./figure-live.js";
import { linkFigureAct, withNextLine } from "./next.js";

const shape = {
  review: reviewInput.optional(),
  project: z.string().min(1).describe("Slug of the project the figure belongs to."),
  spec: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      "A new figure: a SceneSpec (aporia_guide topic scenes shows its anatomy). version and model may be left out " +
        "for a figure without math. A question in it is asked before the reveal.",
    ),
  scene: z
    .string()
    .min(1)
    .optional()
    .describe("A new figure from the library, by id (aporia_guide topic scenes lists them)."),
  figure: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("A saved figure: its number, as aporia_project lists it."),
  version: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("The version of figure; the latest by default."),
  patch: z
    .record(z.string(), z.unknown())
    .optional()
    .describe(
      "JSON Merge Patch over the figure's latest spec: saves a new version in a new card; the old versions and cards do not change.",
    ),
  title: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .optional()
    .describe("Title of a new figure, or of a patched version."),
  reveal: z
    .boolean()
    .optional()
    .describe(
      "Reveal the truth. Refused until the person's prediction is recorded (aporia_record, kind prediction, figure, quote).",
    ),
  set: z
    .record(z.string().min(1), z.number())
    .optional()
    .describe(
      "Param values to show the figure at when it opens. For a figure already on screen use aporia_update. Refused for " +
        "the param the open question varies until the figure is revealed.",
    ),
  focus: z
    .array(z.string().min(1).max(200))
    .max(20)
    .optional()
    .describe(
      "Parts or targets to highlight (`<primitive>.<part>` or a callout target), as you point at them in chat.",
    ),
  display: z
    .enum(["inline", "fullscreen"])
    .optional()
    .describe(
      "fullscreen marks a large figure, so the view offers Expand; it opens inline either way.",
    ),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** Exactly one of spec, scene or figure; patch and version only apply to a saved figure. */
function requireOneSource(input: Input): void {
  const given = [input.spec, input.scene, input.figure].filter((v) => v !== undefined).length;
  if (given !== 1) {
    throw new ToolFailure(
      `aporia_show needs exactly one of spec (a new figure), scene (a library figure) or figure (a saved one); you passed ${String(given)}: ${given === 0 ? "pass one" : "keep one and drop the others"}`,
    );
  }
  if (input.figure === undefined && (input.patch !== undefined || input.version !== undefined)) {
    throw new ToolFailure(
      "patch and version apply to a saved figure: pass figure (the saved figure's number) and drop spec or scene",
    );
  }
}

/** The library scene a call names, or undefined when it names none. An unknown name is refused with the way to list them. */
function libraryOf(deps: ToolDeps, input: Input): LibraryScene | undefined {
  if (input.scene === undefined) return undefined;
  const library = deps.library.get(input.scene);
  if (library === undefined)
    throw new ToolFailure(
      `no library scene "${input.scene}"; aporia_guide topic scenes lists them`,
    );
  return library;
}

/** The title a new figure gets: the one the call gives, else the library's, else the start of the question. */
function titleOf(
  input: Input,
  library: LibraryScene | undefined,
  questionText: string | undefined,
): string {
  return input.title ?? library?.title ?? questionText?.slice(0, 80) ?? "Untitled figure";
}

/** Version 1 of a figure from `scene` (a library scene) or `spec`. */
function newVersion(deps: ToolDeps, input: Input, figure: number, now: string): FigureVersion {
  const library = libraryOf(deps, input);
  const spec = checkSpec(library?.spec ?? input.spec);
  const title = titleOf(input, library, questionOf(spec)?.text);
  return firstVersion({
    figure,
    title,
    spec,
    library: library?.id,
    display: input.display ?? "inline",
    now,
  });
}

/** The id of the card a call opens: each aporia_show is a card of its own, the newest being live. */
const newCard = (): string => randomUUID().slice(0, 8);

/** The saved version a call works on. A patch or a reveal works on the latest version only. */
async function savedBase(
  tx: StoreTx,
  project: ProjectFile,
  figure: number,
  input: Input,
): Promise<FigureVersion> {
  const latest = figureEntry(project, figure)?.latest;
  if (latest === undefined)
    throw new ToolFailure(
      `no figure ${String(figure)} in this project; aporia_project lists the figures`,
    );
  const number = input.version ?? latest;
  if ((input.patch !== undefined || input.reveal === true) && number !== latest) {
    throw new ToolFailure(
      `patch and reveal apply to the latest version (v${String(latest)}); show v${String(number)} without them`,
    );
  }
  const version = await tx.loadFigure(figure, number);
  if (version === undefined)
    throw new ToolFailure(
      `figure ${String(figure)} has no version ${String(number)}; the saved versions are 1 to ${String(latest)}`,
    );
  return version;
}

/** The saved figure after this call: patched, revealed and displayed as asked. `base` comes back unchanged when nothing changes. */
async function changedVersion(
  tx: StoreTx,
  project: ProjectFile,
  change: { readonly figure: number; readonly input: Input; readonly now: string },
): Promise<{ base: FigureVersion; version: FigureVersion }> {
  const { figure, input, now } = change;
  const base = await savedBase(tx, project, figure, input);
  const patched =
    input.patch === undefined
      ? base
      : patchedVersion(base, { patch: input.patch, title: input.title, now });
  const reveal = input.reveal === true ? revealed(project, patched) : patched;
  return { base, version: withDisplay(reveal, input.display) };
}

/** The display state the call asks for, checked against the version it shows. */
function shownOf(input: Input, version: FigureVersion): Shown {
  const set = input.set ?? {};
  const problems = setProblems(version.spec, set, stateOf(version) === "exploring");
  if (problems.length > 0)
    throw new ToolFailure(`set cannot be shown on this figure:\n${problems.join("\n")}`);
  return {
    ...(input.set === undefined ? {} : { set: { ...input.set } }),
    ...(input.focus === undefined ? {} : { focus: [...input.focus] }),
  };
}

/** The state to show: what the call asks for, else what the figure on screen shows now. */
const shownNow = (asked: Shown, project: ProjectFile, version: FigureVersion): Shown =>
  Object.keys(asked).length > 0 ? asked : liveShown(project, version);

async function showNew(
  deps: ToolDeps,
  input: Input,
  context: { project: ProjectFile; tx: StoreTx; now: string },
): Promise<ToolResult> {
  const { project, tx, now } = context;
  const created = newVersion(deps, input, nextFigure(project), now);
  const version = reviewedVersion(
    input.reveal === true ? revealed(project, created) : created,
    project.localization.locale,
    input.review,
    now,
  );
  await requireStageResources(version.spec, { home: deps.home, project: project.slug });
  const shown = { ...liveShown(project, version), ...shownOf(input, version) };
  const saved = await saveFigure(tx, project, version, now);
  const live = await saveLive(tx, saved, version, { ...shown, card: newCard() });
  const linked = await linkFigureAct(tx, live, version, shown.focus);
  return withNextLine(
    figureResult(deps, linked, version, { ...liveShown(linked, version), ...shown }),
    linked,
    {
      now: deps.clock.now(),
      except: version.figure,
    },
  );
}

async function showFigure(deps: ToolDeps, input: Input): Promise<ToolResult> {
  requireOneSource(input);
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    if (input.figure === undefined) return showNew(deps, input, { project, tx, now });
    const changeResult = await changedVersion(tx, project, {
      figure: input.figure,
      input,
      now,
    });
    const { base } = changeResult;
    const version = reviewedVersion(
      changeResult.version,
      project.localization.locale,
      input.review,
      now,
    );
    await requireStageResources(version.spec, { home: deps.home, project: project.slug });
    const asked = shownOf(input, version);
    const retained = compatibleLive(figureEntry(project, input.figure)?.live, base, version.spec);
    const carried = retained ? withLive(project, input.figure, retained) : project;
    const saved = version === base ? carried : await saveFigure(tx, carried, version, now);
    const fresh = version.version !== base.version;
    const live = await saveLive(tx, saved, version, {
      ...asked,
      fresh: fresh && !retained,
      card: newCard(),
    });
    const linked = await linkFigureAct(tx, live, version, asked.focus);
    return withNextLine(
      figureResult(deps, linked, version, shownNow(asked, linked, version)),
      linked,
      {
        now: deps.clock.now(),
        except: version.figure,
      },
    );
  });
}

export const showTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.show,
    title: "Show a figure",
    description:
      "Inspect the draft first (aporia_preview for native SVG, actual browser for external engines; aporia_guide inspection explains the route). Put a NEW figure on screen: one from spec or scene (library), a saved one by figure when it is not on screen any " +
      "more, or a changed drawing (figure with patch). Each call opens a new card in the chat; the newest card of a figure is live and earlier cards stay as they were. The view only draws; the conversation is yours. A figure with a " +
      "question opens without its answer: ask the question in chat, record the person's reply with aporia_record (kind " +
      "prediction, figure, their literal quote), then reveal it with aporia_update. To reveal, step a tour (set) or " +
      "highlight (focus) a figure already shown, use aporia_update, never aporia_show again: the live card " +
      "updates in place. Returns the description, the open question, or the readings after the reveal; those numbers are computed by Aporia: quote them, never estimate.",
    shape,
    ui: RESOURCE.figure,
    handler: (input) => showFigure(deps, input),
  });
