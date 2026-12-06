// aporia_update: changes the figure already on screen, in place (decision 003: one live figure, updated in place and kept live by polling). It reveals it once the
// prediction is recorded, shows it at a tour step (set) or highlights parts (focus) on the live card. It opens no new
// card: the view polls figure_state and applies the figure's display revision. A patch changes the drawing, so it is a
// new card and goes through aporia_show (decision 004: the newest card of a figure is live and earlier cards are history); this tool refuses it.
import { requireStageResources } from "./stage-resources.js";
import { parameterView } from "../shared/presentation-view.js";
import { reviewedVersion, reviewInput } from "./figure-review.js";
import { presentationOf, presentationState } from "@aporia/scene-runtime";
import { z } from "zod";
import { figureEntry, stateOf } from "../domain/figures.js";
import type { FigureVersion, ProjectFile } from "../domain/types.js";
import type { StoreTx } from "../ports/store.js";
import { setProblems } from "../scenes/display-state.js";
import { ensureRenderers } from "../scenes/renderers.js";
import { TOOL } from "../shared/types.js";
import {
  type ToolDeps,
  type ToolResult,
  ToolFailure,
  type ToolSpec,
  defineTool,
  requireProject,
  textResult,
} from "./context.js";
import { liveShown, saveLive } from "./figure-live.js";
import { linkFigureAct, withNextLine } from "./next.js";
import { revealed, saveFigure } from "./figure-version.js";
import { type Shown, updateText } from "./figure-view.js";

const shape = {
  review: reviewInput.optional(),
  project: z.string().min(1).describe("Slug of the project the figure belongs to."),
  figure: z.number().int().min(1).describe("The figure already on screen, by number (Fig. N)."),
  presentation: z
    .string()
    .min(1)
    .max(60)
    .optional()
    .describe(
      "Agent-chosen presentation state id. Applies its parameters, focus and camera; creates no reader controls.",
    ),
  transition: z
    .enum(["cut", "animate"])
    .optional()
    .describe(
      "Presentation change only: cut (default) applies the next state directly; animate requests an authored explanatory transition. Never advances on a timer or reader click.",
    ),
  reveal: z
    .boolean()
    .optional()
    .describe(
      "Reveal the truth on screen. Refused until the person's prediction is recorded (aporia_record, kind prediction, " +
        "figure, quote).",
    ),
  set: z
    .record(z.string().min(1), z.number())
    .optional()
    .describe(
      "Param values to show, e.g. one step of a tour you narrate in chat. Refused for the param the open question " +
        "varies until the figure is revealed.",
    ),
  focus: z
    .array(z.string().min(1).max(200))
    .max(20)
    .optional()
    .describe(
      "Existing parts or targets to emphasize (`<primitive>.<part>` or a callout target); [] clears. Focus does not add geometry or change representation: use presentation, set or patch when the next explanation needs a new visible relation.",
    ),
  patch: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Refused: a patch opens a new card. Use aporia_show with figure and patch."),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** Refuses a call that asks for nothing. */
function requireChange(input: Input): void {
  if (input.patch !== undefined)
    throw new ToolFailure(
      "a patch changes the drawing, so it opens a new card: call aporia_show with figure and patch (and title) instead; aporia_update only reveals, steps, highlights and sets on the card on screen",
    );
  if (input.transition !== undefined && input.presentation === undefined)
    throw new ToolFailure(
      "transition goes with a presentation state: pass presentation (the id of a state the spec declares) or drop transition",
    );
  const asked = [input.reveal, input.set, input.focus, input.presentation, input.review].some(
    (v) => v !== undefined,
  );
  if (!asked)
    throw new ToolFailure(
      "aporia_update needs at least one of presentation, reveal, set, focus or review",
    );
}

async function latestOf(tx: StoreTx, project: ProjectFile, figure: number): Promise<FigureVersion> {
  const latest = figureEntry(project, figure)?.latest;
  const version = latest === undefined ? undefined : await tx.loadFigure(figure, latest);
  if (version === undefined)
    throw new ToolFailure(
      `no figure ${String(figure)} in this project; show it first with aporia_show (aporia_project lists the figures)`,
    );
  return version;
}

/** The latest version after the reveal the call asks for; the same object when it does not reveal. */
const changed = (project: ProjectFile, base: FigureVersion, input: Input): FigureVersion =>
  input.reveal === true ? revealed(project, base) : base;

/** The set and focus the call asks for, checked against the version on screen. */
function askedOf(input: Input, version: FigureVersion): Shown {
  const state = askedState(input, version);
  const set = { ...state?.params, ...input.set };
  const problems = setProblems(version.spec, set, stateOf(version) === "exploring");
  if (problems.length > 0)
    throw new ToolFailure(`set cannot be shown on this figure:\n${problems.join("\n")}`);
  const focus = input.focus ?? state?.focus;
  return {
    ...(input.presentation === undefined
      ? {}
      : { presentation: input.presentation, transition: input.transition ?? "cut" }),
    ...(Object.keys(set).length === 0 ? {} : { set }),
    ...(focus === undefined ? {} : { focus: [...focus] }),
  };
}

/** What changed on screen, in a few words for the model. */
function doneOf(base: FigureVersion, version: FigureVersion, asked: Shown): string {
  const parts = [
    version.revealed && !base.revealed ? "revealed on screen" : "",
    asked.presentation === undefined ? "" : `presentation ${asked.presentation} applied`,
    asked.set === undefined ? "" : "set applied",
    asked.focus === undefined ? "" : asked.focus.length === 0 ? "focus cleared" : "focus applied",
  ].filter((p) => p !== "");
  return `${parts.length === 0 ? "unchanged" : parts.join("; ")}.`;
}

async function update(deps: ToolDeps, input: Input): Promise<ToolResult> {
  requireChange(input);
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const project = requireProject(await tx.load(), input.project);
    const base = await latestOf(tx, project, input.figure);
    const version = reviewedVersion(
      changed(project, base, input),
      project.localization.locale,
      input.review,
      now,
    );
    await requireStageResources(version.spec, { home: deps.home, project: project.slug });
    const asked = askedOf(input, version);
    const saved = version === base ? project : await saveFigure(tx, project, version, now);
    const live = await linkFigureAct(
      tx,
      await saveLive(tx, saved, version, presentationViewOf(saved, version, asked)),
      version,
      asked.focus,
    );
    const text = updateText(live, version, liveShown(live, version), doneOf(base, version, asked));
    const result = textResult(text, {
      structuredContent: {
        project: live.slug,
        figure: version.figure,
        version: version.version,
        state: stateOf(version),
        ...(asked.presentation === undefined ? {} : { presentation: asked.presentation }),
        rev: figureEntry(live, version.figure)?.live?.rev ?? 0,
      },
    });
    return withNextLine(result, live, { now: deps.clock.now(), except: version.figure });
  });
}
function presentationViewOf(project: ProjectFile, version: FigureVersion, asked: Shown): Shown {
  const prior = liveShown(project, version);
  if (!prior.view) return asked;
  const view = parameterView(
    prior.view,
    prior.presentation,
    asked.presentation ?? prior.presentation,
  );
  return view === prior.view ? asked : { ...asked, view };
}

export const updateTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.update,
    title: "Update the figure on screen",
    description:
      "Change a figure already on screen, in place: reveal it (refused until the person's prediction is recorded with " +
      "aporia_record), choose an authored presentation state (presentation, direct cut by default; transition animate only for explanatory choreography), set parameters or highlight parts (focus). " +
      "Opens no new card; use it instead of calling aporia_show again. A patch (a changed drawing) is not done here: it opens a new card with aporia_show figure and patch. Returns a short status and, once " +
      "revealed, the readings, which are numbers computed by Aporia: quote them, never estimate.",
    shape,
    handler: (input) => update(deps, input),
  });

/** The refusal of an undeclared presentation state: the ids that exist, or that none do and what to do about it. */
function unknownState(asked: string, version: FigureVersion): string {
  const states = Object.keys(presentationOf(version.spec)?.states ?? {});
  return states.length === 0
    ? `unknown presentation state "${asked}": this figure declares no presentation states; drop presentation, or add states with a patch`
    : `unknown presentation state "${asked}"; the states are: ${states.join(", ")}`;
}

function askedState(input: Input, version: FigureVersion) {
  if (input.presentation !== undefined && stateOf(version) !== "exploring")
    throw new ToolFailure(
      "presentation changes need the open prediction revealed first: record the person's prediction with aporia_record, " +
        "reveal with aporia_update (reveal true), then change the presentation",
    );
  if (
    input.presentation !== undefined &&
    !Object.hasOwn(presentationOf(version.spec)?.states ?? {}, input.presentation)
  )
    throw new ToolFailure(unknownState(input.presentation, version));
  return input.presentation === undefined
    ? undefined
    : presentationState(version.spec, input.presentation);
}
