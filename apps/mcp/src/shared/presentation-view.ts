import { presentationOf } from "@aporia/scene-runtime";
import type { FigureViewState, ShowMeta } from "./types.js";
function cues(meta: ShowMeta): {
  state: string;
  revision: number;
  cameras: Readonly<Record<string, unknown>>;
  params: Readonly<Record<string, number>>;
} {
  const presentation = presentationOf(meta.spec),
    id = meta.presentation ?? presentation?.initial ?? "",
    state = presentation?.states[id];
  const native = nativeCameras(state?.stageCameras);
  return {
    state: id,
    revision: meta.presentationRevision ?? 0,
    cameras: { ...state?.cameras, ...native },
    params: state?.params ?? {},
  };
}
function nativeCameras(cameras: Readonly<Record<string, unknown>> = {}) {
  return Object.fromEntries(
    Object.entries(cameras).map(([ref, pose]) => {
      const dot = ref.indexOf(".");
      return [`${ref.slice(0, dot)}._camera.${ref.slice(dot + 1)}`, pose];
    }),
  );
}
export function presentationParamChanged(before: ShowMeta, after: ShowMeta, name: string): boolean {
  const a = cues(before),
    b = cues(after);
  return (
    Object.hasOwn(b.params, name) &&
    (a.state !== b.state || a.revision !== b.revision || a.params[name] !== b.params[name])
  );
}
/** A new explicit camera cue supersedes the saved reader view; unrelated progression does not. */
export function presentationView(
  view: FigureViewState,
  before: ShowMeta | undefined,
  after: ShowMeta,
): FigureViewState {
  if (!before) return view;
  const a = cues(before),
    b = cues(after),
    current = parameterView(view, a.state, b.state, a.revision !== b.revision);
  if (!current.cameras) return current;
  const entries = Object.entries(current.cameras);
  const retained = entries.filter(
    ([id]) =>
      !Object.hasOwn(b.cameras, id) ||
      (a.state === b.state &&
        a.revision === b.revision &&
        JSON.stringify(a.cameras[id]) === JSON.stringify(b.cameras[id])),
  );
  return retained.length === entries.length
    ? current
    : { ...current, cameras: Object.fromEntries(retained) };
}
/** A new requested presentation owns its actor poses; reopening the same state retains reader quantities. */
export function parameterView(
  view: FigureViewState,
  before: string | undefined,
  after: string | undefined,
  changed = false,
): FigureViewState {
  return (!changed && before === after) || !view.parameters?.length
    ? view
    : { ...view, parameters: [] };
}
