// figure_state (app only): the figure as it stands for the widget, and what the person did on it (trail, readings) saved
// with the version so the view can resume, and the figure's display revision an open view polls to update in place
// (docs/DESIGN.md §3.2, decision 003).
import { ViewStateSchema, cleanView } from "./view-state.js";
import { z } from "zod";
import { figureEntry } from "../domain/figures.js";
import { PROVENANCES, type FigureVersion, type ProjectFile } from "../domain/types.js";
import { ensureRenderers } from "../scenes/renderers.js";
import type { StoreTx } from "../ports/store.js";
import { RESOURCE, TOOL, type FigureStateResult, type Readout } from "../shared/types.js";
import {
  ToolFailure,
  type ToolDeps,
  type ToolResult,
  type ToolSpec,
  defineTool,
  requireProject,
  textResult,
} from "./context.js";
import { figureView } from "./figure-view.js";
import { settledParams } from "./settled-params.js";
import { saveLive, liveShown } from "./figure-live.js";
import { saveFigure } from "./figure-version.js";
import { latestShown } from "./recent.js";

const shape = {
  view: ViewStateSchema.optional(),
  project: z.string().min(1).optional(),
  figure: z.number().int().min(1).optional(),
  version: z.number().int().min(1).optional(),
  follow: z.boolean().optional(),
  latest: z.boolean().optional(),
  trail: z
    .array(
      z.object({
        control: z.string().min(1).max(100),
        value: z.unknown(),
        at: z.string().min(1).max(40),
      }),
    )
    .max(500)
    .optional(),
  readouts: z
    .array(
      z.object({
        key: z.string().min(1).max(100),
        label: z.string().min(1).max(200),
        value: z.union([z.string(), z.number(), z.boolean()]),
        unit: z.string().max(20).optional(),
        provenance: z.enum(PROVENANCES),
      }),
    )
    .optional(),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** The figure a call reads: the one it names, or (`latest`) the one this server last showed. */
interface Target {
  readonly project: string;
  readonly figure: number;
  /** Undefined reads the latest version. */
  readonly version: number | undefined;
}

function targetOf(input: Input): Target {
  if (input.latest === true && input.figure === undefined) {
    const shown = latestShown(input.project);
    if (!shown) throw new ToolFailure("no figure has been shown by this server yet");
    return { ...shown, version: undefined };
  }
  if (input.project === undefined || input.figure === undefined || input.version === undefined)
    throw new ToolFailure("figure_state needs project, figure and version, or latest true");
  return {
    project: input.project,
    figure: input.figure,
    version: input.follow === true ? undefined : input.version,
  };
}

/** The version asked for, or the figure's latest (`follow`, `latest`: a live view swaps to a patched version). */
async function savedVersion(
  tx: StoreTx,
  project: ProjectFile,
  target: Target,
): Promise<FigureVersion> {
  const entry = figureEntry(project, target.figure);
  if (entry === undefined)
    throw new ToolFailure(`no figure ${String(target.figure)} in this project`);
  const number = target.version ?? entry.latest;
  const version = await tx.loadFigure(target.figure, number);
  if (version === undefined)
    throw new ToolFailure(`figure ${String(target.figure)} has no version ${String(number)}`);
  return version;
}

type WidgetReadout = NonNullable<Input["readouts"]>[number];

const readoutOf = (reading: WidgetReadout): Readout => ({
  key: reading.key,
  label: reading.label,
  value: reading.value,
  provenance: reading.provenance,
  ...(reading.unit === undefined ? {} : { unit: reading.unit }),
});

/** The version with the trail and readings the widget sent; the same object when it sent neither or follows another one. */
function withWidgetState(base: FigureVersion, input: Input): FigureVersion {
  if (input.trail === undefined && input.readouts === undefined) return base;
  if (input.version === undefined || base.version !== input.version) return base;
  return {
    ...base,
    trail: input.trail ?? base.trail,
    readouts: input.readouts === undefined ? base.readouts : input.readouts.map(readoutOf),
  };
}

async function state(deps: ToolDeps, input: Input): Promise<ToolResult> {
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  const target = targetOf(input);
  return deps.store.transact(target.project, async (tx) => {
    const found = requireProject(await tx.load(), target.project);
    const base = await savedVersion(tx, found, target);
    const version = withWidgetState(base, input);
    const saved = version === base ? found : await saveFigure(tx, found, version, now);
    const params = input.version === version.version ? settledParams(base, input.trail) : {};
    const project =
      Object.keys(params).length === 0
        ? saved
        : await saveLive(tx, saved, version, { set: params });
    const viewed =
      shouldSaveView(input, found, version) && input.view
        ? await saveLive(tx, project, version, { view: cleanView(input.view, version.spec) })
        : project;
    const view = figureView(deps, viewed, version, liveShown(viewed, version));
    const result: FigureStateResult = {
      ...view.meta,
      revealed: view.meta.state === "exploring",
      title: view.structured.title,
      ...(view.structured.question === undefined ? {} : { question: view.structured.question }),
      ...(view.structured.newerVersion === undefined
        ? {}
        : { newerVersion: view.structured.newerVersion }),
    };
    return textResult(view.text, { structuredContent: { ...result } });
  });
}

export const figureStateTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.figureState,
    title: "Figure state",
    description:
      "The figure's current state for the widgets (display revision, revealed, set, focus; the latest version with " +
      "follow), saving the trail and readings the person produced.",
    shape,
    ui: RESOURCE.figure,
    appOnly: true,
    handler: (input) => state(deps, input),
  });

function shouldSaveView(input: Input, project: ProjectFile, version: FigureVersion): boolean {
  if (input.view === undefined || input.version !== version.version) return false;
  const prior = figureEntry(project, version.figure)?.live?.view;
  return JSON.stringify(prior) !== JSON.stringify(cleanView(input.view, version.spec));
}
