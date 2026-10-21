import { describe, expect, it } from "vitest";

import { createConversationStore, snapshotOf } from "./conversationStore";

describe("createConversationStore", () => {
  it("starts idle with no thread, session or stream", () => {
    expect(createConversationStore().getState()).toMatchObject({
      threadId: null,
      sessionId: null,
      streamUrl: null,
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

  it("records the thread, session, stream and status", () => {
    const store = createConversationStore();
    store.getState().setThreadId("t-1");
    store.getState().setSessionId("s-1");
    store.getState().setStreamUrl("/api/v1/sessions/s-1/stream");
    store.getState().setStatus("error");
    expect(store.getState()).toMatchObject({
      threadId: "t-1",
      sessionId: "s-1",
      streamUrl: "/api/v1/sessions/s-1/stream",
      status: "error",
    });
  });

  it("restores a persisted snapshot and resets the status to idle", () => {
    const store = createConversationStore();
    store.getState().setStatus("error");
    store.getState().restore({ threadId: "t-1", sessionId: "s-1", streamUrl: "/s", clientSeq: 4 });
    expect(store.getState()).toMatchObject({
      threadId: "t-1",
      sessionId: "s-1",
      streamUrl: "/s",
      clientSeq: 4,
      status: "idle",
    });
  });

  it("snapshots only the identifiers and counter", () => {
    const store = createConversationStore();
    store.getState().setThreadId("t-1");
    store.getState().setStatus("submitting");
    expect(snapshotOf(store.getState())).toEqual({
      threadId: "t-1",
      sessionId: null,
      streamUrl: null,
      clientSeq: 0,
    });
  });
});
