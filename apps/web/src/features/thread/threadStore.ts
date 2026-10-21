import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

import type { SessionEvent } from "../session/contracts";
import { appendLearnerMessage, EMPTY_THREAD, updateFigure } from "./threadData";
import { reduceThreadEvent } from "./reduceThreadEvent";
import type { LearnerInput, ThreadData } from "./threadTypes";

export interface ThreadState extends ThreadData {
  /** Figure the next free message is about ("Preguntar desde aquí"); cleared after sending. */
  readonly askFromId: string | null;
  readonly applyEvent: (event: SessionEvent) => void;
  readonly addLearnerMessage: (input: LearnerInput) => void;
  readonly setParam: (momentId: string, param: string, value: number) => void;
  readonly markPinned: (momentId: string) => void;
  readonly setAskFrom: (momentId: string | null) => void;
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
  };
}

export function createThreadStore(): StoreApi<ThreadState> {
  return createStore<ThreadState>()((set) => ({
    ...EMPTY_THREAD,
    askFromId: null,
    applyEvent: (event) => {
      set((state) => reduceThreadEvent(threadDataOf(state), event));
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
    restore: (data) => {
      set({ ...data, askFromId: null });
    },
  }));
}

export type ThreadStore = StoreApi<ThreadState>;

export const threadStore: ThreadStore = createThreadStore();

export function useThreadStore<T>(selector: (state: ThreadState) => T): T {
  return useStore(threadStore, selector);
}
