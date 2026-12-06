import { unchangedPoll } from "./figure-poll.js";
// figure_state (app only): the figure as it stands for the widget, and what the person did on it (trail, readings) saved
// with the version so the view can resume, and the figure's display revision an open view polls to update in place
//.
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
import { figureView, type Shown } from "./figure-view.js";
import { settledParams } from "./settled-params.js";
import { recordLive, liveShown } from "./figure-live.js";
import { saveFigure } from "./figure-version.js";

const shape = {
  known: z
    .object({
      rev: z.number().int().min(0),
      state: z.enum(["question", "predicted", "exploring"]),
      locale: z.string().max(80),
    })
    .optional(),
  view: ViewStateSchema.optional(),
  readoutState: z
    .object({
      params: z
        .record(z.string().min(1).max(100), z.number())
        .refine((v) => Object.keys(v).length <= 12),
      presentation: z.string().min(1).max(60).optional(),
      presentationRevision: z.number().int().min(0).optional(),
    })
    .optional(),
  project: z.string().min(1).optional(),
  figure: z.number().int().min(1).optional(),
  version: z.number().int().min(1).optional(),
  follow: z.boolean().optional(),
  card: z.string().min(1).max(40).optional(),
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
        value: z.union([z.string().max(200), z.number(), z.boolean()]),
        unit: z.string().max(20).optional(),
        provenance: z.enum(PROVENANCES),
      }),
    )
    .max(96)
    .optional(),
} satisfies z.ZodRawShape;

type Input = z.infer<z.ZodObject<typeof shape>>;

/** The figure a call reads: the one it names, at the version it names or (`follow`, a live card) the latest. */
interface Target {
  readonly project: string;
  readonly figure: number;
  readonly version: number;
  readonly follow: boolean;
}

function targetOf(input: Input): Target {
  if (input.project === undefined || input.figure === undefined || input.version === undefined)
    throw new ToolFailure(
      "figure_state needs project, figure and version; a view that lost its figure cannot read another one",
    );
  return {
    project: input.project,
    figure: input.figure,
    version: input.version,
    follow: input.follow === true,
  };
}

/**
 * True when the asking card is not the figure's live card. A read without a card (a view recovering
 * its figure) is not superseded; a gesture without one is, once any card exists: it comes from a card that predates them.
 */
const isSuperseded = (asking: string | undefined, live: string | undefined): boolean =>
  asking !== live;

/** The version asked for; the figure's latest when a live card follows (`follow`: a view swaps to a patched version). */
async function savedVersion(
  tx: StoreTx,
  project: ProjectFile,
  target: Target,
  card: string | undefined,
): Promise<FigureVersion> {
  const entry = figureEntry(project, target.figure);
  if (entry === undefined)
    throw new ToolFailure(`no figure ${String(target.figure)} in this project`);
  const history = card !== undefined && isSuperseded(card, entry.live?.card);
  const number = target.follow && !history ? entry.latest : target.version;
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
  const next = {
    ...base,
    trail: input.trail ?? base.trail,
    readoutState: input.readouts === undefined ? base.readoutState : input.readoutState,
    readouts: input.readouts === undefined ? base.readouts : input.readouts.map(readoutOf),
  };
  const snapshot = (v: FigureVersion) => JSON.stringify([v.trail, v.readouts, v.readoutState]);
  return snapshot(next) === snapshot(base) ? base : next;
}

async function state(deps: ToolDeps, input: Input): Promise<ToolResult> {
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  const target = targetOf(input);
  return deps.store.transact(target.project, async (tx) => {
    const found = requireProject(await tx.load(), target.project);
    const unchanged = unchangedPoll(input, found, {
      figure: target.figure,
      version: target.follow ? undefined : target.version,
    });
    if (unchanged) return textResult("", { structuredContent: unchanged });
    const base = await savedVersion(tx, found, target, input.card);
    const { project, version } = await persistWidgetState(tx, found, base, { input, now });
    const view = figureView(deps, project, version, liveShown(project, version));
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

/** Coalesces gesture, computed values and camera into one durable figure/project write. */
async function persistWidgetState(
  tx: StoreTx,
  found: ProjectFile,
  base: FigureVersion,
  change: { input: Input; now: string },
): Promise<{ project: ProjectFile; version: FigureVersion }> {
  const { input, now } = change;
  if (!heard(found, base, input)) return { project: found, version: base };
  const version = withWidgetState(base, input);
  const params = widgetParams(base, input);
  const view = widgetView(input, found, version);
  const hasParams = Object.keys(params).length > 0;
  const project =
    hasParams || view !== undefined
      ? recordLive(found, version, {
          ...(hasParams ? { set: params } : {}),
          ...(view === undefined ? {} : { view }),
        })
      : found;
  if (version === base && project === found) return { project, version };
  const snapshot = withLiveSnapshot(project, version);
  return { project: await saveFigure(tx, project, snapshot, now), version: snapshot };
}
/** True when the call comes from the figure's live card, on its latest version, with a reader state that is still current. */
function heard(found: ProjectFile, base: FigureVersion, input: Input): boolean {
  const entry = figureEntry(found, base.figure);
  if (entry?.latest !== base.version || isSuperseded(input.card, entry.live?.card)) return false;
  return !staleReaderState(input, liveShown(found, base));
}
function staleReaderState(input: Input, shown: Shown): boolean {
  const observed = input.readoutState,
    required = input.view?.parameters !== undefined;
  if (!observed) return required;
  const sameRevision = observed.presentationRevision === (shown.presentationRevision ?? 0),
    sameState = observed.presentation === shown.presentation;
  return required
    ? !sameRevision || !sameState
    : (observed.presentationRevision !== undefined && !sameRevision) ||
        (observed.presentation !== undefined && !sameState);
}

export const figureStateTool = (deps: ToolDeps): ToolSpec<typeof shape> =>
  defineTool({
    name: TOOL.figureState,
    title: "Figure state",
    description:
      "Internal to the figure view (app-only); never call it from the conversation. The figure's current state for the widgets (display revision, revealed, set, focus; the latest version with " +
      "follow), saving the trail and readings the person produced.",
    shape,
    ui: RESOURCE.figure,
    appOnly: true,
    handler: (input) => state(deps, input),
  });

function widgetParams(base: FigureVersion, input: Input): Record<string, number> {
  return input.version === base.version ? settledParams(base, input.trail) : {};
}

function widgetView(input: Input, project: ProjectFile, version: FigureVersion) {
  if (!input.view || input.version !== version.version) return undefined;
  const prior = figureEntry(project, version.figure)?.live?.view;
  const view = cleanView(
    {
      ...input.view,
      ...(input.view.parameters === undefined && prior?.parameters !== undefined
        ? { parameters: prior.parameters }
        : {}),
    },
    version.spec,
  );
  return JSON.stringify(prior) === JSON.stringify(view) ? undefined : view;
}

function withLiveSnapshot(project: ProjectFile, version: FigureVersion): FigureVersion {
  const live = figureEntry(project, version.figure)?.live;
  return live === undefined ? version : { ...version, live };
}
