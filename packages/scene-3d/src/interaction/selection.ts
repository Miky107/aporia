/** Keyboard selection state: which pickable object has keyboard focus and which one is selected. */
export interface SelectionState {
  readonly focused: string | undefined;
  readonly selected: string | undefined;
}

export const EMPTY_SELECTION: SelectionState = { focused: undefined, selected: undefined };

/** O(n) Next (`step` 1) or previous (-1) id, wrapping; the first or last when nothing is focused. */
export function cycle(
  ids: readonly string[],
  current: string | undefined,
  step: 1 | -1,
): string | undefined {
  if (ids.length === 0) return undefined;
  const at = current === undefined ? -1 : ids.indexOf(current);
  const start = at === -1 ? (step === 1 ? -1 : 0) : at;
  return ids[(start + step + ids.length) % ids.length];
}

/** O(n) Like `cycle`, but leaves the scene at either end: past the last or first id the result is `undefined`. */
export function tabStep(
  ids: readonly string[],
  current: string | undefined,
  step: 1 | -1,
): string | undefined {
  if (ids.length === 0) return undefined;
  const at = current === undefined ? -1 : ids.indexOf(current);
  if (at === -1) return ids[step === 1 ? 0 : ids.length - 1];
  return ids[at + step];
}

export type SelectionAction = "next" | "previous" | "tabNext" | "tabPrevious" | "select" | "clear";

/** O(n) Pure transition of the selection for an action. `select` with nothing focused keeps the selection. */
export function reduceSelection(
  state: SelectionState,
  action: SelectionAction,
  ids: readonly string[],
): SelectionState {
  const transitions: Readonly<Record<SelectionAction, () => SelectionState>> = {
    next: () => ({ ...state, focused: cycle(ids, state.focused, 1) }),
    previous: () => ({ ...state, focused: cycle(ids, state.focused, -1) }),
    tabNext: () => ({ ...state, focused: tabStep(ids, state.focused, 1) }),
    tabPrevious: () => ({ ...state, focused: tabStep(ids, state.focused, -1) }),
    select: () => ({ ...state, selected: state.focused ?? state.selected }),
    clear: () => EMPTY_SELECTION,
  };
  return transitions[action]();
}
