import { stageParameterRanges } from "../../src/shared/stage-drags.js";
import { nativeGestureParams } from "@aporia/scene-runtime";
import type { SceneSpec } from "@aporia/core";
import { waitForResource } from "../shared/abort.js";
import type { CameraPose } from "../../src/shared/types.js";
import { shownParams } from "./shown.js";
// One painted figure version: the 2D scene, the external engines in its slots, its controls and readouts. The shell
// opens a session per figure:version and talks to it only through this surface; a new version disposes the old one.
import { presentationState, controlsOf, type SceneControl } from "@aporia/scene-runtime";

import type { FigureViewState, ShowMeta, TrailStep } from "../../src/shared/types.js";
import type { Text } from "../shared/i18n.js";
import { themeSnapshot } from "../shared/theme.js";
import type { AssetSource } from "./engines/chunks.js";
import { axesOf, draggablesOf, snapped } from "./interact/targets.js";
import { mountExternals, type Externals, type ExternalsOptions } from "./engines/externals.js";
import { loadScene2d, paintScene2d, type Scene2d } from "./engines/scene2d.js";
import type { Phase } from "./state/machine.js";
import { sceneReadouts, type ReadoutRow } from "./view/readouts.js";

type Numbers = Readonly<Record<string, number>>;

export interface SessionOptions {
  readonly allowDegrade?: boolean;
  readonly signal?: AbortSignal;
  readonly meta: ShowMeta;
  readonly host: HTMLElement;
  readonly layer: HTMLElement;
  readonly text: Text;
  readonly reducedMotion: boolean;
  readonly assets: AssetSource;
  readonly phase: Phase;
  readonly width: number;
  readonly height: number;
  /** A sandbox reported a value, or an element was selected in an engine. */
  readonly onHeight?: (height: number) => void;
  readonly onChange: () => void;
  readonly onParamInput?: (param: string, value: number) => void;
  readonly onParamSettle?: (param: string, value: number) => void;
  readonly onView?: (slot: string, pose: CameraPose) => void;
  readonly onSelect: (id: string) => void;
  readonly onDegrade: (reason: string) => void;
}

/** Where a figure's chunks and assets come from: the version's base when it names one, else the host's resources. */
export function assetsOf(
  meta: ShowMeta,
  read: (uri: string) => Promise<string | undefined>,
): AssetSource {
  return { ...(meta.assetsBase ? { base: meta.assetsBase } : {}), read };
}

export interface FigureSession {
  prepareHandoff?(prior: FigureSession): { commit(): void; activate(): void } | undefined;
  readonly ready?: Promise<void>;
  readonly hasSpatial: boolean;
  resetView(): void;
  present?(id: string | undefined, animate: boolean): void;
  preparePresentation?(id: string | undefined, animate: boolean): () => void;
  restoreView?(view: FigureViewState): void;
  highlight?(ids: readonly string[]): void;
  readonly scene: Scene2d;
  readonly controls: readonly SceneControl[];
  /** Scene readouts and sandbox values, in that order. O(primitives + derived). */
  readouts(): ReadoutRow[];
  setParams(partial: Numbers): void;
  reveal(phase: Phase): void;
  resize(width: number, height: number): void;
  retheme(): void;
  focus(ids: readonly string[]): void;
  dispose(): void;
}

/** Stages the runtime reveals in each phase: nothing until the reveal, then the person's prediction and the answer. O(1). */
export const stagesOf = (phase: Phase): string[] =>
  phase === "exploring" ? ["prediction", "answer"] : [];

/** The last numeric value the trail recorded for each known param (`control` is the param's name). O(trail). */
export function paramsFromTrail(
  trail: readonly TrailStep[],
  known: Numbers,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const step of trail) {
    if (step.control in known && typeof step.value === "number" && Number.isFinite(step.value))
      out[step.control] = step.value;
  }
  return out;
}

/** Loads the renderers the spec needs, paints it and mounts its externals. Rejects when the spec cannot be painted. */
export async function openSession(o: SessionOptions): Promise<FigureSession> {
  await waitForResource(loadScene2d(o.meta.spec), o.signal);
  o.signal?.throwIfAborted();
  const localization = o.meta.localization;
  const first = paintScene2d(o.host, o.meta.spec, {
    localization,
    width: o.width,
    height: o.height,
    reducedMotion: o.reducedMotion,
    revealed: stagesOf(o.phase),
  });
  const restored = paramsFromTrail(o.meta.trail, first.instance.params);
  if (Object.keys(restored).length > 0) first.setParams(restored);
  first.setParams(shownParams(o.meta, first.instance.params));
  const session = sessionOf(first, o);
  let released = false;
  const release = (): void => {
    if (released) return;
    released = true;
    session.dispose();
  };
  const abort = release;
  o.signal?.addEventListener("abort", abort, { once: true });
  try {
    await waitForResource(session.ready ?? Promise.resolve(), o.signal);
    o.signal?.throwIfAborted();
    return session;
  } catch (error) {
    release();
    throw error;
  } finally {
    o.signal?.removeEventListener("abort", abort);
  }
}

function dragCallbacks(o: SessionOptions, allowed: () => boolean) {
  const controls = controlsOf(o.meta.spec),
    drags = draggablesOf(o.meta.spec, controls);
  // Compile authoritative ranges once; pointer frames only do a map lookup.
  const ranges = new Map([...drags.flatMap(axesOf), ...controls].map((c) => [c.param, c]));
  const native = nativeGestureParams(o.meta.spec as SceneSpec),
    domains = stageParameterRanges(o.meta.spec);
  const rangeOf = (param: string) =>
    (native.has(param) ? domains[param] : undefined) ?? ranges.get(param);
  return {
    drags,
    ...(o.onParamInput === undefined
      ? {}
      : {
          onParamInput: (param: string, value: number) => {
            if (allowed()) {
              const control = rangeOf(param);
              if (control) o.onParamInput?.(param, snapped(control, value));
            }
          },
        }),
    ...(o.onParamSettle === undefined
      ? {}
      : {
          onParamSettle: (param: string, value: number) => {
            if (allowed()) {
              const control = rangeOf(param);
              if (control) o.onParamSettle?.(param, snapped(control, value));
            }
          },
        }),
  };
}

function combinedReadouts(
  scene: Scene2d,
  o: SessionOptions,
  rows: ReadonlyMap<string, ReadoutRow>,
): ReadoutRow[] {
  return [...sceneReadouts(o.meta.spec, scene.instance.derived), ...rows.values()];
}

function contentSizing(scene: Scene2d, o: SessionOptions): Pick<ExternalsOptions, "onHeight"> {
  return scene.instance.externals.length === 1 &&
    ["sandbox", "stage"].includes(scene.instance.externals[0]?.type ?? "") &&
    o.onHeight
    ? { onHeight: o.onHeight }
    : {};
}

const sessionExternals = new WeakMap<FigureSession, Externals>();
function sessionOf(scene: Scene2d, o: SessionOptions): FigureSession {
  const sandboxRows = new Map<string, ReadoutRow>();
  let stages = stagesOf(o.phase);
  const externals: Externals = mountExternals(scene.instance.externals, o.width, o.height, {
    ...externalState(o),
    layer: o.layer,
    project: o.meta.project,
    spec: o.meta.spec,
    assets: o.assets,
    localization: o.meta.localization,
    t: o.text.t,
    reducedMotion: o.reducedMotion,
    revealed: stages.includes("answer"),
    theme: () => themeSnapshot(o.layer.ownerDocument),
    ...contentSizing(scene, o),
    onReadout: (decl, value) => {
      writeSandboxReadout(sandboxRows, decl, value);
      o.onChange();
    },
    ...dragCallbacks(o, () => stages.includes("answer")),
    onSelect: o.onSelect,
    onDegrade: o.onDegrade,
  });
  const session: FigureSession = {
    ready: externals.ready ?? Promise.resolve(),
    hasSpatial: scene.instance.externals.some(spatialSlot),
    resetView: externals.reset,
    ...viewCommands(externals, o),
    scene,
    controls: controlsOf(o.meta.spec),
    readouts: () => combinedReadouts(scene, o, sandboxRows),
    setParams: (partial) => {
      scene.setParams(partial);
      externals.update(scene.instance.externals);
    },
    reveal: (phase) => {
      const next = stagesOf(phase);
      if (next.join() === stages.join()) return;
      stages = next;
      scene.reveal(next);
      if (next.includes("answer")) externals.reveal();
    },
    resize: (width, height) => {
      scene.resize(width, height);
      externals.layout(scene.instance.externals, width, height);
    },
    retheme: () => {
      externals.retheme();
    },
    focus: (ids) => {
      externals.focus(ids);
    },
    dispose: () => {
      externals.dispose();
      scene.dispose();
    },
  };
  sessionExternals.set(session, externals);
  return session;
}

function externalState(
  o: SessionOptions,
): Pick<ExternalsOptions, "presentation" | "cameras" | "view" | "onView"> {
  return {
    ...(o.meta.presentation === undefined ? {} : { presentation: o.meta.presentation }),
    cameras: presentationState(o.meta.spec, o.meta.presentation)?.cameras ?? {},
    ...(o.meta.view === undefined ? {} : { view: o.meta.view }),
    ...(o.onView === undefined ? {} : { onView: o.onView }),
  };
}

function writeSandboxReadout(
  rows: Map<string, ReadoutRow>,
  decl: { key: string; label: string; unit?: string },
  value: string | number | boolean,
): void {
  rows.set(decl.key, {
    key: decl.key,
    label: decl.label,
    value,
    provenance: "code",
    ...(decl.unit ? { unit: decl.unit } : {}),
  });
}

function viewCommands(
  externals: Externals,
  o: SessionOptions,
): Pick<
  FigureSession,
  "present" | "preparePresentation" | "restoreView" | "highlight" | "prepareHandoff"
> {
  return {
    prepareHandoff: (prior) => {
      const old = sessionExternals.get(prior);
      return old ? externals.prepareHandoff?.(old) : undefined;
    },
    preparePresentation: (id, animate) =>
      externals.preparePresentation?.(
        id,
        presentationState(o.meta.spec, id)?.cameras ?? {},
        animate,
      ) ??
      (() => {
        externals.present(id, presentationState(o.meta.spec, id)?.cameras ?? {}, animate);
      }),
    present: (id, animate) => {
      externals.present(id, presentationState(o.meta.spec, id)?.cameras ?? {}, animate);
    },
    restoreView: (view) => {
      externals.restore(view);
    },
    highlight: (ids) => {
      externals.highlight(ids);
    },
  };
}

function hasStageSpace(composition: unknown): boolean {
  const nodes = (composition as { nodes?: { kind?: string }[] } | undefined)?.nodes;
  return nodes?.some((n) => n.kind === "space3d") ?? false;
}

function spatialSlot(slot: { type: string; props: Readonly<Record<string, unknown>> }): boolean {
  return (
    slot.type === "space3d" || (slot.type === "stage" && hasStageSpace(slot.props["composition"]))
  );
}
