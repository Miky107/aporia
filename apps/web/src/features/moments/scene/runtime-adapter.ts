// The only module of apps/web that imports @aporia/scene-runtime. Everything else works with
// SceneFrame, so moving to createSceneInstance / keyed patches later is a change to this file alone.
import {
  applyPatch,
  controlsOf,
  displayProblemsAsync,
  patch,
  renderSceneAsync,
  toSvgString,
} from "@aporia/scene-runtime";
import type {
  Degradation,
  DisplayProblem,
  LiveRegion,
  SceneControl,
  VNode,
} from "@aporia/scene-runtime";

export type { Degradation, DisplayProblem, LiveRegion, SceneControl, VNode };
export type VChild = VNode | string;

export type SceneParams = Readonly<Record<string, number>>;

export interface SceneSettings {
  readonly params: SceneParams;
  readonly width: number;
  readonly reducedMotion: boolean;
}

/** What the view needs from one render. */
export interface SceneFrame {
  readonly tree: VNode;
  readonly a11yText: string;
  readonly degradation: Degradation;
  readonly live: readonly LiveRegion[];
}

/** Runtime default figure is 640x400. */
const ASPECT_RATIO = 400 / 640;

export const MIN_SCENE_WIDTH = 160;
export const DEFAULT_SCENE_WIDTH = 640;

export const sceneHeight = (width: number): number => Math.round(width * ASPECT_RATIO);

/**
 * Renders a spec (any value: the runtime validates and degrades, it never throws). Resolves once the renderers the
 * spec needs are loaded; the runtime loads them on demand, so the first render of a primitive waits for its chunk.
 */
export async function renderFrame(spec: unknown, settings: SceneSettings): Promise<SceneFrame> {
  const width = Math.max(MIN_SCENE_WIDTH, Math.round(settings.width));
  const { tree, a11yText, degradation, live } = await renderSceneAsync(spec, {
    params: settings.params,
    width,
    height: sceneHeight(width),
    reducedMotion: settings.reducedMotion,
  });
  return { tree, a11yText, degradation, live };
}

/**
 * Returns `next` with every unchanged subtree sharing identity with `previous`, so memoized
 * node components skip them. The diff is the runtime's `patch`; `applyPatch` rebuilds only the
 * touched paths.
 */
export function advanceFrame(previous: SceneFrame | undefined, next: SceneFrame): SceneFrame {
  if (previous === undefined) {
    return next;
  }
  const ops = patch(previous.tree, next.tree);
  return { ...next, tree: ops.length === 0 ? previous.tree : applyPatch(previous.tree, ops) };
}

/** Static SVG markup of a frame (export, thumbnails, tests). */
export function frameToSvg(frame: SceneFrame): string {
  return toSvgString(frame.tree);
}

/**
 * The display gate: every reason the spec must not reach the learner (a part that could not be drawn, an unbound param
 * or readout, a raw id as a label, text cut off or on top of other text). Empty means it may be shown. Checked at the
 * default 640x400 canvas. Never rejects.
 */
export function figureProblems(spec: unknown): Promise<DisplayProblem[]> {
  return displayProblemsAsync(spec, {
    width: DEFAULT_SCENE_WIDTH,
    height: sceneHeight(DEFAULT_SCENE_WIDTH),
  });
}

/** The controls the host draws for a spec: sliders, steppers and toggles, each setting one param the figure reads. */
export function figureControls(spec: unknown): SceneControl[] {
  return controlsOf(spec);
}
