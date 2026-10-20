import { describe, expect, it } from "vitest";

import { createConversationStore } from "./conversationStore";

describe("createConversationStore", () => {
  it("starts idle with no thread or session", () => {
    expect(createConversationStore().getState()).toMatchObject({
      threadId: null,
      sessionId: null,
      clientSeq: 0,
      status: "idle",
    });
  });

  it("hands out clientSeq values in order", () => {
    const store = createConversationStore();
    expect(store.getState().takeClientSeq()).toBe(0);
    expect(store.getState().takeClientSeq()).toBe(1);
    expect(store.getState().clientSeq).toBe(2);
  });

  it("records the thread, session and status", () => {
    const store = createConversationStore();
    store.getState().setThreadId("t-1");
    store.getState().setSessionId("s-1");
    store.getState().setStatus("error");
    expect(store.getState()).toMatchObject({ threadId: "t-1", sessionId: "s-1", status: "error" });
  });
});
