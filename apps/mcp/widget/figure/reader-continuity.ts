import { presentationView, presentationParamChanged } from "../../src/shared/presentation-view.js";
import {
  compatibleParam,
  compatibleView,
  sameQuestion,
  readerOwned,
} from "../../src/shared/scene-continuity.js";
import type { FigureViewState, ShowMeta } from "../../src/shared/types.js";
import type { FigureModel } from "./state/machine.js";
import { TRAIL_LIMIT } from "./state/machine.js";
interface ReaderSnapshot {
  readonly model: FigureModel;
  readonly params: Readonly<Record<string, number>>;
  readonly view: FigureViewState;
}
/** Read this at publication time, after the old figure's last possible reader gesture. */
export function readerContinuity(
  previous: ReaderSnapshot,
  next: FigureModel,
): {
  readonly model: FigureModel;
  readonly params: Readonly<Record<string, number>>;
  readonly view: FigureViewState;
} {
  const before = previous.model.meta,
    after = next.meta;
  if (!before || !after || !readerContinuityAllowed(previous.model, next))
    return { model: next, params: {}, view: after?.view ?? {} };
  const params = Object.fromEntries(
    Object.entries(previous.params).filter(
      ([name, value]) =>
        Number.isFinite(value) &&
        readerOwned(after.spec, name) &&
        compatibleParam(before.spec, after.spec, name) &&
        !changedSet(before, after, name),
    ),
  );
  const kept = compatibleView(previous.view, before.spec, after.spec),
    view = presentationView(
      { ...after.view, ...kept, cameras: { ...after.view?.cameras, ...kept.cameras } },
      before,
      after,
    );
  const trail = [
    ...next.trail,
    ...previous.model.trail.filter((t) => compatibleParam(before.spec, after.spec, t.control)),
  ];
  const unique = new Map(trail.map((t) => [JSON.stringify([t.control, t.at, t.value]), t]));
  return { model: { ...next, trail: [...unique.values()].slice(-TRAIL_LIMIT) }, params, view };
}
export function readerContinuityAllowed(a: FigureModel, b: FigureModel): boolean {
  const previous = a.ref,
    next = b.ref;
  if (!previous || !next) return false;
  return (
    previous.project === next.project &&
    previous.figure === next.figure &&
    a.newerVersion === undefined &&
    b.newerVersion === undefined &&
    sameQuestion(a.meta?.spec, b.meta?.spec)
  );
}
function changedSet(a: ShowMeta, b: ShowMeta, name: string): boolean {
  return (
    presentationParamChanged(a, b, name) ||
    (Object.hasOwn(b.set ?? {}, name) && b.set?.[name] !== a.set?.[name])
  );
}
