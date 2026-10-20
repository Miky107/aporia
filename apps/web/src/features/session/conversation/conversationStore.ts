import type { StoreApi } from "zustand/vanilla";
import { createStore } from "zustand/vanilla";

export type ConversationStatus = "idle" | "submitting" | "error";

export interface ConversationState {
  readonly threadId: string | null;
  readonly sessionId: string | null;
  /** Next clientSeq to send with a learner turn. */
  readonly clientSeq: number;
  readonly status: ConversationStatus;
  readonly setThreadId: (threadId: string) => void;
  readonly setSessionId: (sessionId: string) => void;
  readonly setStatus: (status: ConversationStatus) => void;
  /** Returns the current clientSeq and advances it. */
  readonly takeClientSeq: () => number;
}

export function createConversationStore(): StoreApi<ConversationState> {
  return createStore<ConversationState>()((set, get) => ({
    threadId: null,
    sessionId: null,
    clientSeq: 0,
    status: "idle",
    setThreadId: (threadId) => {
      set({ threadId });
    },
    setSessionId: (sessionId) => {
      set({ sessionId });
    },
    setStatus: (status) => {
      set({ status });
    },
    takeClientSeq: () => {
      const seq = get().clientSeq;
      set({ clientSeq: seq + 1 });
      return seq;
    },
  }));
}

export type ConversationStore = ReturnType<typeof createConversationStore>;

export const conversationStore: ConversationStore = createConversationStore();
