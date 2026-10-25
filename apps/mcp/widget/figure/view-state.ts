import type { FigureSession } from "./session.js";
import type { SelectionFlow } from "./selection.js";
import type { CameraPose, FigureViewState, ShowMeta } from "../../src/shared/types.js";

/** Identity of a painted figure version. */
export const versionKey = (meta: ShowMeta): string =>
  `${meta.project}:${String(meta.figure)}:${String(meta.version)}`;
/** Save intent names, never transient animation frames or a fabricated reader attempt. */
export function inputView(
  session: FigureSession,
  state: FigureViewState,
  partial: Readonly<Record<string, number>>,
): FigureViewState {
  session.setParams(partial, "reader");
  return {
    ...state,
    parameters: [...new Set([...(state.parameters ?? []), ...Object.keys(partial)])],
  };
}

/** Keeps an unchanged camera referentially stable to avoid persistence loops. */
export function withCamera(
  state: FigureViewState,
  slot: string,
  pose: CameraPose,
): FigureViewState {
  if (JSON.stringify(state.cameras?.[slot]) === JSON.stringify(pose)) return state;
  return { ...state, cameras: { ...state.cameras, [slot]: pose } };
}

/** Restores a saved view without reporting a new reader action. */
export function restoreView(
  session: FigureSession,
  state: FigureViewState,
  selection: SelectionFlow,
): void {
  const id = state.selection?.[0];
  if (id) selection.restore(id);
  session.restoreView?.(state);
}
