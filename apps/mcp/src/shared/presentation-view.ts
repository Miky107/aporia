import { presentationOf } from "@aporia/scene-runtime";
import type { FigureViewState, ShowMeta } from "./types.js";
function cues(meta: ShowMeta): {
  state: string;
  cameras: Readonly<Record<string, unknown>>;
  params: Readonly<Record<string, number>>;
} {
  const presentation = presentationOf(meta.spec),
    id = meta.presentation ?? presentation?.initial ?? "",
    state = presentation?.states[id];
  const native = Object.fromEntries(
    Object.entries(state?.stageCameras ?? {}).map(([ref, pose]) => {
      const dot = ref.indexOf(".");
      return [`${ref.slice(0, dot)}._camera.${ref.slice(dot + 1)}`, pose];
    }),
  );
  return { state: id, cameras: { ...state?.cameras, ...native }, params: state?.params ?? {} };
}
export function presentationParamChanged(before: ShowMeta, after: ShowMeta, name: string): boolean {
  const a = cues(before),
    b = cues(after);
  return (
    Object.hasOwn(b.params, name) && (a.state !== b.state || a.params[name] !== b.params[name])
  );
}
/** A new explicit camera cue supersedes the saved reader view; unrelated progression does not. */
export function presentationView(
  view: FigureViewState,
  before: ShowMeta | undefined,
  after: ShowMeta,
): FigureViewState {
  if (!before || !view.cameras) return view;
  const a = cues(before),
    b = cues(after),
    entries = Object.entries(view.cameras);
  const retained = entries.filter(
    ([id]) =>
      !Object.hasOwn(b.cameras, id) ||
      (a.state === b.state && JSON.stringify(a.cameras[id]) === JSON.stringify(b.cameras[id])),
  );
  return retained.length === entries.length
    ? view
    : { ...view, cameras: Object.fromEntries(retained) };
}
