import { useCallback, useMemo } from "react";
import { useStore } from "zustand";

import { turnApi } from "./api";
import { conversationStore } from "./conversation/conversationStore";
import type { ConversationStatus } from "./conversation/conversationStore";
import { useSessionStream } from "./stream/SessionStreamProvider";
import { submitLearnerTurn } from "./submitLearnerTurn";
import type { SubmitOptions } from "./submitLearnerTurn";
import { threadStore } from "../thread/threadStore";

export interface ConversationApi {
  /** Sends a learner message. Pass fromMomentId to answer or ask about a figure. */
  readonly submit: (text: string, options?: SubmitOptions) => void;
  readonly status: ConversationStatus;
}

export function useConversation(): ConversationApi {
  const { connect } = useSessionStream();
  const status = useStore(conversationStore, (state) => state.status);
  const deps = useMemo(
    () => ({
      api: turnApi,
      connect: (streamUrl: string) => connect(streamUrl),
      conversation: conversationStore,
      thread: threadStore,
    }),
    [connect],
  );
  const submit = useCallback(
    (text: string, options: SubmitOptions = {}) => {
      void submitLearnerTurn(text, options, deps);
    },
    [deps],
  );
  return { submit, status };
}
