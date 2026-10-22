// aporia_show: shows a new figure (a spec or a library scene), a saved figure, a patch of it as a new version, or reveals it
// once the person has predicted. The model reads the short text; the widget reads _meta (docs/DESIGN.md §3.1).
import { z } from "zod";
import { figureEntry, nextFigure } from "../domain/figures.js";
import { mergePatch } from "../domain/merge-patch.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import type { LibraryScene } from "../scenes/library.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { questionOf } from "../scenes/truth.js";
import { problemsText, validateSpec } from "../scenes/validate.js";
import { RESOURCE, TOOL } from "../shared/types.js";
import {
  type ToolDeps,
  type ToolResult,
  ToolFailure,
  type ToolSpec,
  defineTool,
  requireProject,
} from "./context.js";
import { figureResult } from "./figure-view.js";
import { firstVersion, nextVersion, revealed, saveFigure, withDisplay } from "./figure-version.js";

const shape = {
  project: z.string().min(1).describe("Slug of the project the figure belongs to."),
  spec: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("A new figure: a SceneSpec. A question in it is asked before the reveal."),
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
      "JSON Merge Patch over the figure's latest spec. Saves a new version; the old ones do not change.",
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
    .describe("Reveal the truth. Refused while the figure's question has no prediction."),
  display: z
    .enum(["inline", "fullscreen"])
    .optional()
    .describe("How the widget opens the figure. Default inline."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** Exactly one of spec, scene or figure; patch and version only apply to a saved figure. */
function requireOneSource(input: Input): void {
  const given = [input.spec, input.scene, input.figure].filter((v) => v !== undefined).length;
  if (given !== 1) {
    throw new ToolFailure(
      "aporia_show needs exactly one of spec (a new figure), scene (a library figure) or figure (a saved one)",
    );
  }
  if (input.figure === undefined && (input.patch !== undefined || input.version !== undefined)) {
    throw new ToolFailure("patch and version apply to a saved figure: pass figure too");
  }
}

/** Refuses a spec that does not validate, listing each problem with its path. */
function checkSpec(spec: unknown): void {
  const problems = validateSpec(spec);
  if (problems.length > 0) {
    throw new ToolFailure(
      `the spec is not valid; fix these and call aporia_show again:\n${problemsText(problems)}`,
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
  const spec = library?.spec ?? input.spec;
  checkSpec(spec);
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
    throw new ToolFailure(`figure ${String(figure)} has no version ${String(number)}`);
  return version;
}

/** The version after a patch, checked against the validator. */
function patchedVersion(base: FigureVersion, input: Input, now: string): FigureVersion {
  const spec = mergePatch(base.spec, input.patch);
  checkSpec(spec);
  return nextVersion(base, { spec, title: input.title ?? base.title, now });
}

/** The saved figure after this call: patched, revealed and displayed as asked. `base` comes back unchanged when nothing changes. */
async function changedVersion(
  tx: StoreTx,
  project: ProjectFile,
  change: { readonly figure: number; readonly input: Input; readonly now: string },
): Promise<{ base: FigureVersion; version: FigureVersion }> {
  const { figure, input, now } = change;
  const base = await savedBase(tx, project, figure, input);
  const patched = input.patch === undefined ? base : patchedVersion(base, input, now);
  const reveal = input.reveal === true ? revealed(project, patched) : patched;
  return { base, version: withDisplay(reveal, input.display) };
}

async function showFigure(deps: ToolDeps, input: Input): Promise<ToolResult> {
  requireOneSource(input);
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    if (input.figure === undefined) {
      const created = newVersion(deps, input, nextFigure(project), now);
      const version = input.reveal === true ? revealed(project, created) : created;
      const saved = await saveFigure(tx, project, version, now);
      return figureResult(deps, saved, version);
    }
    const { base, version } = await changedVersion(tx, project, {
      figure: input.figure,
      input,
      now,
    });
    if (version === base) return figureResult(deps, project, version);
    const saved = await saveFigure(tx, project, version, now);
    return figureResult(deps, saved, version);
  });
}

export const showTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.show,
    title: "Show a figure",
    description:
      "Show a figure: a new one from spec or scene (library), a saved one by figure, a patch saved as a new version, or the reveal " +
      "once the person has predicted. Returns the description, the open question, or the readings after the reveal.",
    shape,
    ui: RESOURCE.figure,
    handler: (input) => showFigure(deps, input),
  });
