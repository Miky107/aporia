import { useCallback, useMemo } from "react";
import { useStore } from "zustand";

import { chatStore } from "../chat/chatStore";
import { momentStore } from "../moments/momentStore";
import { turnApi } from "./api";
import { conversationStore } from "./conversation/conversationStore";
import type { ConversationStatus } from "./conversation/conversationStore";
import { useSessionStream } from "./stream/SessionStreamProvider";
import { submitLearnerTurn } from "./submitLearnerTurn";

export interface ConversationApi {
  readonly submit: (text: string) => void;
  readonly status: ConversationStatus;
}

export function useConversation(): ConversationApi {
  const { connect } = useSessionStream();
  const status = useStore(conversationStore, (state) => state.status);
  const deps = useMemo(
    () => ({
      api: turnApi,
      connect,
      conversation: conversationStore,
      chat: chatStore,
      moments: momentStore,
    }),
    [connect],
  );
  const submit = useCallback(
    (text: string) => {
      void submitLearnerTurn(text, deps);
    },
    [deps],
  );
  return { submit, status };
}
