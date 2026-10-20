import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

import {
  addMomentCard,
  appendTutorDelta,
  appendUserMessage,
} from "./chatModel";
import type { ChatItem, MomentCardInput } from "./chatModel";

export interface ChatState {
  readonly items: readonly ChatItem[];
  readonly addUserMessage: (text: string) => void;
  readonly appendTutorDelta: (turnId: string, text: string) => void;
  readonly addMomentCard: (card: MomentCardInput) => void;
}

export const chatStore = createStore<ChatState>()((set, get) => ({
  items: [],
  addUserMessage: (text) => {
    set({ items: appendUserMessage(get().items, text) });
  },
  appendTutorDelta: (turnId, text) => {
    set({ items: appendTutorDelta(get().items, turnId, text) });
  },
  addMomentCard: (card) => {
    set({ items: addMomentCard(get().items, card) });
  },
}));

export function useChatStore<T>(selector: (state: ChatState) => T): T {
  return useStore(chatStore, selector);
}
