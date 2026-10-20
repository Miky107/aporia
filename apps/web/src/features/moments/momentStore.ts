import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import { addMoment, findMoment } from "./momentModel";
import type { NumericParams, PanelMoment } from "./momentModel";
import { INITIAL_CURSOR, receivePatch } from "./momentPatches";
import type { PatchCursor, PatchOps } from "./momentPatches";

export interface MomentState {
  readonly moments: readonly PanelMoment[];
  /** Moment the learner opened from the chat or strip; null means "present". */
  readonly focusedId: string | null;
  /** Patch ordering state by moment id; `applied` is the memoization key next to the id. */
  readonly cursors: Readonly<Record<string, PatchCursor>>;
  /** Control values the learner set, by moment id. */
  readonly params: Readonly<Record<string, NumericParams>>;
  /** Moment ids the learner pinned (ADR-018). */
  readonly pinned: Readonly<Record<string, true>>;
  readonly add: (moment: PanelMoment) => void;
  readonly focus: (id: string) => void;
  readonly returnToPresent: () => void;
  /** Applies a moment.patch: JSON-Patch over the moment's spec, in patchSeq order. */
  readonly applyPatch: (momentId: string, patchSeq: number, ops: PatchOps) => void;
  readonly setParam: (momentId: string, param: string, value: number) => void;
  readonly markPinned: (momentId: string) => void;
}

export const momentStore = createStore<MomentState>()((set, get) => ({
  moments: [],
  focusedId: null,
  cursors: {},
  params: {},
  pinned: {},
  add: (moment) => {
    set({ moments: addMoment(get().moments, moment) });
  },
  focus: (id) => {
    set({ focusedId: id });
  },
  returnToPresent: () => {
    set({ focusedId: null });
  },
  applyPatch: (momentId, patchSeq, ops) => {
    const { moments, cursors } = get();
    const moment = findMoment(moments, momentId);
    if (moment === undefined) {
      return;
    }
    const outcome = receivePatch(moment.spec, cursors[momentId] ?? INITIAL_CURSOR, patchSeq, ops);
    set({
      cursors: { ...cursors, [momentId]: outcome.cursor },
      moments:
        outcome.spec === moment.spec
          ? moments
          : moments.map((m) => (m.id === momentId ? { ...m, spec: outcome.spec } : m)),
    });
  },
  setParam: (momentId, param, value) => {
    const { params } = get();
    set({ params: { ...params, [momentId]: { ...params[momentId], [param]: value } } });
  },
  markPinned: (momentId) => {
    set({ pinned: { ...get().pinned, [momentId]: true } });
  },
}));

export function useMomentStore<T>(selector: (state: MomentState) => T): T {
  return useStore(momentStore, selector);
}

/** The focused moment, or undefined when the learner is at the present. */
export function useFocusedMoment(): PanelMoment | undefined {
  return useStore(momentStore, (state) =>
    state.focusedId === null ? undefined : findMoment(state.moments, state.focusedId),
  );
}
