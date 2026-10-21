import type { Mock } from "vitest";
import type { StoreApi } from "zustand/vanilla";
import { describe, expect, it, vi } from "vitest";

import { MOMENT_ID, SESSION_ID, THREAD_ID } from "../../test/fixtures";
import { createThreadStore } from "../thread/threadStore";
import type { ThreadState } from "../thread/threadStore";
import type { TurnApi } from "./api";
import type { Thread } from "./contracts";
import { createConversationStore } from "./conversation/conversationStore";
import type { ConversationState } from "./conversation/conversationStore";
import { submitLearnerTurn } from "./submitLearnerTurn";
import type { SubmitDeps } from "./submitLearnerTurn";

const THREAD: Thread = {
  id: THREAD_ID,
  title: "integrals",
  mode: "learn",
  state: "active",
  createdAt: "2026-10-19T10:00:00Z",
  updatedAt: "2026-10-19T10:00:00Z",
};
// The api reports an absolute streamUrl; the web opens it through the dev proxy.
const STREAM_URL = `http://localhost:8787/v1/sessions/${SESSION_ID}/stream`;
const PROXIED_STREAM_URL = `/api/v1/sessions/${SESSION_ID}/stream`;

interface Harness {
  readonly deps: SubmitDeps;
  readonly createThread: Mock<TurnApi["createThread"]>;
  readonly createSession: Mock<TurnApi["createSession"]>;
  readonly postTurn: Mock<TurnApi["postTurn"]>;
  readonly connect: Mock<(streamUrl: string) => Promise<void>>;
  readonly conversation: StoreApi<ConversationState>;
  readonly thread: StoreApi<ThreadState>;
}

/** Fresh stores and fake API for each test. */
function harness(): Harness {
  const conversation = createConversationStore();
  const thread = createThreadStore();
  const createThread = vi.fn<TurnApi["createThread"]>().mockResolvedValue(THREAD);
  const createSession = vi.fn<TurnApi["createSession"]>().mockResolvedValue({
    sessionId: SESSION_ID,
    streamUrl: STREAM_URL,
  });
  const postTurn = vi.fn<TurnApi["postTurn"]>().mockResolvedValue(undefined);
  const connect = vi.fn<(streamUrl: string) => Promise<void>>().mockResolvedValue(undefined);
  const deps: SubmitDeps = {
    api: { createThread, createSession, postTurn },
    connect,
    conversation,
    thread,
  };
  return { deps, createThread, createSession, postTurn, connect, conversation, thread };
}

describe("submitLearnerTurn on the first turn", () => {
  it("adds the learner message and creates thread, session and turn in order", async () => {
    const { deps, createThread, createSession, postTurn, connect, conversation, thread } =
      harness();
    await submitLearnerTurn("integrals", { fromMomentId: null, role: "message" }, deps);

    expect(thread.getState().items).toEqual([
      { kind: "learner", id: "learner-1", text: "integrals", fromMomentId: null, role: "message" },
    ]);
    expect(createThread).toHaveBeenCalledWith({ goal: "integrals", lang: "en" });
    expect(createSession).toHaveBeenCalledWith(THREAD_ID);
    expect(connect).toHaveBeenCalledWith(PROXIED_STREAM_URL);
    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, {
      clientSeq: 0,
      modality: "text",
      text: "integrals",
      lang: "en",
      fromMomentId: null,
    });
    expect(conversation.getState()).toMatchObject({
      threadId: THREAD_ID,
      sessionId: SESSION_ID,
      streamUrl: STREAM_URL,
      status: "idle",
    });
  });

  it("opens the stream before posting the turn", async () => {
    const { deps, connect, postTurn } = harness();
    const order: string[] = [];
    connect.mockImplementation(() => {
      order.push("connect");
      return Promise.resolve();
    });
    postTurn.mockImplementation(() => {
      order.push("postTurn");
      return Promise.resolve();
    });
    await submitLearnerTurn("hello", { fromMomentId: null, role: "message" }, deps);
    expect(order).toEqual(["connect", "postTurn"]);
  });

  it("trims the text and sends nothing for a blank message", async () => {
    const { deps, createThread, postTurn, thread } = harness();
    await submitLearnerTurn("   ", { fromMomentId: null, role: "message" }, deps);
    expect(createThread).not.toHaveBeenCalled();
    expect(postTurn).not.toHaveBeenCalled();
    expect(thread.getState().items).toEqual([]);

    await submitLearnerTurn("  hola  ", { fromMomentId: null, role: "message" }, deps);
    expect(thread.getState().items[0]).toMatchObject({ text: "hola" });
    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, expect.objectContaining({ text: "hola" }));
  });
});

describe("submitLearnerTurn on later turns", () => {
  it("reuses the thread and session and advances clientSeq", async () => {
    const { deps, createThread, createSession, connect, postTurn } = harness();
    await submitLearnerTurn("uno", { fromMomentId: null, role: "message" }, deps);
    await submitLearnerTurn("dos", { fromMomentId: null, role: "message" }, deps);

    expect(createThread).toHaveBeenCalledTimes(1);
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(postTurn).toHaveBeenLastCalledWith(SESSION_ID, {
      clientSeq: 1,
      modality: "text",
      text: "dos",
      lang: "en",
      fromMomentId: null,
    });
  });

  it("does not reconnect when the restored session is already known", async () => {
    const { deps, createSession, connect, postTurn, conversation } = harness();
    conversation
      .getState()
      .restore({ threadId: THREAD_ID, sessionId: SESSION_ID, streamUrl: STREAM_URL, clientSeq: 3 });
    await submitLearnerTurn("retomo", { fromMomentId: null, role: "message" }, deps);
    expect(createSession).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, expect.objectContaining({ clientSeq: 3 }));
  });

  it("sends an answer to a figure as fromMomentId and records it as the figure's answer", async () => {
    const { deps, postTurn, thread } = harness();
    await submitLearnerTurn("Un cuadrado", { fromMomentId: MOMENT_ID, role: "answer" }, deps);
    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, {
      clientSeq: 0,
      modality: "text",
      text: "Un cuadrado",
      lang: "es",
      fromMomentId: MOMENT_ID,
    });
    expect(thread.getState().items[0]).toMatchObject({ fromMomentId: MOMENT_ID, role: "answer" });
  });

  it("sends the language the learner writes in and keeps it through a short reply", async () => {
    const { deps, createThread, postTurn } = harness();
    await submitLearnerTurn(
      "Quiero entender las integrales",
      { fromMomentId: null, role: "message" },
      deps,
    );
    await submitLearnerTurn("42", { fromMomentId: null, role: "message" }, deps);

    expect(createThread).toHaveBeenCalledWith(expect.objectContaining({ lang: "es" }));
    expect(postTurn).toHaveBeenLastCalledWith(
      SESSION_ID,
      expect.objectContaining({ text: "42", lang: "es" }),
    );
  });

  it("clears the ask banner once the message is sent", async () => {
    const { deps, thread } = harness();
    thread.getState().setAskFrom(MOMENT_ID);
    await submitLearnerTurn("y luego?", { fromMomentId: MOMENT_ID, role: "message" }, deps);
    expect(thread.getState().askFromId).toBeNull();
  });
});

describe("submitLearnerTurn failures", () => {
  it("sets status error and does not reject when creating the thread fails", async () => {
    const { deps, createThread, conversation, thread } = harness();
    createThread.mockRejectedValue(new Error("network down"));
    await expect(
      submitLearnerTurn("hello", { fromMomentId: null, role: "message" }, deps),
    ).resolves.toBeUndefined();
    expect(conversation.getState().status).toBe("error");
    expect(conversation.getState().threadId).toBeNull();
    expect(thread.getState().items).toHaveLength(1);
  });

  it("keeps the session unset when the stream cannot open", async () => {
    const { deps, connect, conversation } = harness();
    connect.mockRejectedValue(new Error("Session stream failed before opening"));
    await submitLearnerTurn("hello", { fromMomentId: null, role: "message" }, deps);
    expect(conversation.getState().status).toBe("error");
    expect(conversation.getState().sessionId).toBeNull();
  });

  it("sets status error when the turn post fails", async () => {
    const { deps, postTurn, conversation } = harness();
    postTurn.mockRejectedValue(new Error("500"));
    await submitLearnerTurn("hello", { fromMomentId: null, role: "message" }, deps);
    expect(conversation.getState().status).toBe("error");
  });
});
