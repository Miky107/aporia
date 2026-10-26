import type { FigureModel } from "./state/machine.js";
import type { FigureSession } from "./session.js";
import { prepareLatest } from "./prepare-session.js";
import type { readerContinuity } from "./reader-continuity.js";
import type { FigureViewState } from "../../src/shared/types.js";
import { figureHeight } from "./view/stage.js";
import { aspectOf } from "./view/aspect.js";
import { recoverSessionHeight } from "./view/fit-session.js";
/** Reconcile reader state and current host dimensions immediately before publishing. */
export function publicationState(
  session: FigureSession,
  input: {
    retained: ReturnType<typeof readerContinuity>;
    initialView: FigureViewState | undefined;
    width: number;
    maxHeight: number;
  },
): { model: FigureModel; view: FigureViewState; height: number } {
  const { model, params } = input.retained,
    view = input.initialView ?? input.retained.view;
  let height = figureHeight(input.width, input.maxHeight, aspectOf(model.meta?.spec));
  if (model.meta)
    prepareLatest(session, {
      meta: { ...model.meta, view },
      readerParams: params,
      phase: model.phase,
      width: input.width,
      height,
    });
  height = recoverSessionHeight(session, {
    width: input.width,
    height,
    maxHeight: input.maxHeight,
    spec: model.meta?.spec,
  });
  return { model, view, height };
}
