import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

export type ConversationStatus = "idle" | "submitting" | "error";

/** Server ids and counters that identify the learner's session; persisted with the thread. */
export interface ConversationSnapshot {
  readonly threadId: string | null;
  readonly sessionId: string | null;
  readonly streamUrl: string | null;
  readonly clientSeq: number;
}

export interface ConversationState extends ConversationSnapshot {
  readonly status: ConversationStatus;
  readonly setThreadId: (threadId: string) => void;
  readonly setSessionId: (sessionId: string) => void;
  readonly setStreamUrl: (streamUrl: string) => void;
  readonly setStatus: (status: ConversationStatus) => void;
  /** Returns the current clientSeq and advances it. */
  readonly takeClientSeq: () => number;
  /** Replaces the ids with a persisted snapshot (reload). */
  readonly restore: (snapshot: ConversationSnapshot) => void;
}

export function createConversationStore(): StoreApi<ConversationState> {
  return createStore<ConversationState>()((set, get) => ({
    threadId: null,
    sessionId: null,
    streamUrl: null,
    clientSeq: 0,
    status: "idle",
    setThreadId: (threadId) => {
      set({ threadId });
    },
    setSessionId: (sessionId) => {
      set({ sessionId });
    },
    setStreamUrl: (streamUrl) => {
      set({ streamUrl });
    },
    setStatus: (status) => {
      set({ status });
    },
    takeClientSeq: () => {
      const seq = get().clientSeq;
      set({ clientSeq: seq + 1 });
      return seq;
    },
    restore: (snapshot) => {
      set({ ...snapshot, status: "idle" });
    },
  }));
}

export function snapshotOf(state: ConversationSnapshot): ConversationSnapshot {
  return {
    threadId: state.threadId,
    sessionId: state.sessionId,
    streamUrl: state.streamUrl,
    clientSeq: state.clientSeq,
  };
}

export type ConversationStore = ReturnType<typeof createConversationStore>;

export const conversationStore: ConversationStore = createConversationStore();
