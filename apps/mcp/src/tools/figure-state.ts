// figure_state (app only): the figure as it stands for the widget, and what the person did on it (trail, readings) saved
// with the version so the studio and picture-in-picture can resume (docs/DESIGN.md §3.2).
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
import { saveFigure } from "./figure-version.js";

const shape = {
  project: z.string().min(1),
  figure: z.number().int().min(1),
  version: z.number().int().min(1),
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

async function savedVersion(
  tx: StoreTx,
  project: ProjectFile,
  input: Input,
): Promise<FigureVersion> {
  if (figureEntry(project, input.figure) === undefined)
    throw new ToolFailure(`no figure ${String(input.figure)} in this project`);
  const version = await tx.loadFigure(input.figure, input.version);
  if (version === undefined)
    throw new ToolFailure(`figure ${String(input.figure)} has no version ${String(input.version)}`);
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

/** The version with the trail and readings the widget sent; the same object when it sent neither. */
function withWidgetState(base: FigureVersion, input: Input): FigureVersion {
  if (input.trail === undefined && input.readouts === undefined) return base;
  return {
    ...base,
    trail: input.trail ?? base.trail,
    readouts: input.readouts === undefined ? base.readouts : input.readouts.map(readoutOf),
  };
}

async function state(deps: ToolDeps, input: Input): Promise<ToolResult> {
  await ensureRenderers();
  const now = deps.clock.now().toISOString();
  return deps.store.transact(input.project, async (tx) => {
    const found = requireProject(await tx.load(), input.project);
    const base = await savedVersion(tx, found, input);
    const version = withWidgetState(base, input);
    const project = version === base ? found : await saveFigure(tx, found, version, now);
    const view = figureView(deps, project, version);
    const result: FigureStateResult = {
      ...view.meta,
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
      "The figure's current state for the widgets, saving the trail and readings the person produced.",
    shape,
    ui: RESOURCE.figure,
    appOnly: true,
    handler: (input) => state(deps, input),
  });
