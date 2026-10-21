import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

import type { SessionEvent } from "../session/contracts";
import { appendLearnerMessage, EMPTY_THREAD, updateFigure } from "./threadData";
import { applyModeEvent, INITIAL_MODE_CLOCK, isCurrentRead } from "./modeOrder";
import type { ModeClock } from "./modeOrder";
import { reduceThreadEvent } from "./reduceThreadEvent";
import type { LearnerInput, ThreadData, ThreadStance } from "./threadTypes";

export interface ThreadState extends ThreadData, ModeClock {
  /** Figure the next free message is about ("Preguntar desde aquí"); cleared after sending. */
  readonly askFromId: string | null;
  readonly applyEvent: (event: SessionEvent) => void;
  readonly addLearnerMessage: (input: LearnerInput) => void;
  readonly setParam: (momentId: string, param: string, value: number) => void;
  readonly markPinned: (momentId: string) => void;
  readonly setAskFrom: (momentId: string | null) => void;
  /** Takes the stance the server reports (GET or PATCH /threads/{threadId}). */
  readonly setStance: (stance: ThreadStance | null) => void;
  /** Takes the stance of a read stamped with `modeVersion` when issued; dropped if a live mode event came after. */
  readonly applyRead: (stance: ThreadStance, stamp: number) => void;
  /** Replaces the thread with a persisted snapshot (reload). */
  readonly restore: (data: ThreadData) => void;
}

/** The persisted part of the store; actions and UI state are excluded. */
export function threadDataOf(state: ThreadData): ThreadData {
  return {
    title: state.title,
    items: state.items,
    figures: state.figures,
    figureOrder: state.figureOrder,
    lastSeq: state.lastSeq,
    ...(state.stance === undefined || state.stance === null ? {} : { stance: state.stance }),
  };
}

export function createThreadStore(): StoreApi<ThreadState> {
  return createStore<ThreadState>()((set) => ({
    ...EMPTY_THREAD,
    ...INITIAL_MODE_CLOCK,
    askFromId: null,
    applyEvent: (event) => {
      set((state) =>
        event.name === "thread.mode_changed"
          ? applyModeEvent(threadDataOf(state), state, event)
          : reduceThreadEvent(threadDataOf(state), event),
      );
    },
    addLearnerMessage: (input) => {
      set((state) => appendLearnerMessage(threadDataOf(state), input));
    },
    setParam: (momentId, param, value) => {
      set((state) =>
        updateFigure(threadDataOf(state), momentId, (figure) => ({
          ...figure,
          params: { ...figure.params, [param]: value },
        })),
      );
    },
    markPinned: (momentId) => {
      set((state) =>
        updateFigure(threadDataOf(state), momentId, (figure) => ({ ...figure, pinned: true })),
      );
    },
    setAskFrom: (askFromId) => {
      set({ askFromId });
    },
    setStance: (stance) => {
      set({ stance });
    },
    applyRead: (stance, stamp) => {
      set((state) => (isCurrentRead(state, stamp) ? { stance } : {}));
    },
    restore: (data) => {
      // A snapshot without a stance must not inherit the previous thread's.
      // A switch also invalidates reads issued for the thread being left.
      set((state) => ({
        ...data,
        stance: data.stance ?? null,
        askFromId: null,
        modeVersion: state.modeVersion + 1,
        lastModeSeq: null,
      }));
    },
  }));
}

export type ThreadStore = StoreApi<ThreadState>;

export const threadStore: ThreadStore = createThreadStore();

export function useThreadStore<T>(selector: (state: ThreadState) => T): T {
  return useStore(threadStore, selector);
}
