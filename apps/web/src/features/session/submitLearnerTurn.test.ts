import type { Mock } from "vitest";
import type { StoreApi } from "zustand/vanilla";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { chatStore } from "../chat/chatStore";
import { momentStore } from "../moments/momentStore";
import { makeMoment, MOMENT_ID, SESSION_ID, THREAD_ID } from "../../test/fixtures";
import type { TurnApi } from "./api";
import type { Thread } from "./contracts";
import { createConversationStore } from "./conversation/conversationStore";
import type { ConversationState } from "./conversation/conversationStore";
import { submitLearnerTurn } from "./submitLearnerTurn";
import type { SubmitDeps } from "./submitLearnerTurn";

// Pin the dev token off so the expectations do not depend on a developer's apps/web/.env.local.
vi.mock("./api/authToken", async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, apiToken: undefined };
});

const THREAD: Thread = {
  id: THREAD_ID,
  title: "integrals",
  mode: "learn",
  state: "active",
  createdAt: "2026-10-19T10:00:00Z",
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
}

/** Fresh conversation store and fake API; the view stores are reset in beforeEach. */
function harness(): Harness {
  const conversation = createConversationStore();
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
    chat: chatStore,
    moments: momentStore,
  };
  return { deps, createThread, createSession, postTurn, connect, conversation };
}

beforeEach(() => {
  chatStore.setState({ items: [] });
  momentStore.setState({ moments: [], focusedId: null });
});

describe("submitLearnerTurn on the first turn", () => {
  it("adds the learner message and creates thread, session and turn in order", async () => {
    const { deps, createThread, createSession, postTurn, connect, conversation } = harness();
    await submitLearnerTurn("integrals", deps);

    expect(chatStore.getState().items).toEqual([{ kind: "user", id: "chat-1", text: "integrals" }]);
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
    await submitLearnerTurn("hello", deps);
    expect(order).toEqual(["connect", "postTurn"]);
  });
});

describe("submitLearnerTurn on later turns", () => {
  it("reuses the thread and session and advances clientSeq", async () => {
    const { deps, createThread, createSession, connect, postTurn } = harness();
    await submitLearnerTurn("uno", deps);
    await submitLearnerTurn("dos", deps);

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

  it("sends the focused moment as fromMomentId", async () => {
    const { deps, postTurn } = harness();
    momentStore.getState().add(makeMoment(MOMENT_ID, 1, "Palabras"));
    momentStore.getState().focus(MOMENT_ID);
    await submitLearnerTurn("and then?", deps);
    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, {
      clientSeq: 0,
      modality: "text",
      text: "and then?",
      lang: "en",
      fromMomentId: MOMENT_ID,
    });
  });
});

describe("submitLearnerTurn failures", () => {
  it("sets status error and does not reject when creating the thread fails", async () => {
    const { deps, createThread, conversation } = harness();
    createThread.mockRejectedValue(new Error("network down"));
    await expect(submitLearnerTurn("hello", deps)).resolves.toBeUndefined();
    expect(conversation.getState().status).toBe("error");
    expect(conversation.getState().threadId).toBeNull();
  });

  it("keeps the session unset when the stream cannot open", async () => {
    const { deps, connect, conversation } = harness();
    connect.mockRejectedValue(new Error("Session stream failed before opening"));
    await submitLearnerTurn("hello", deps);
    expect(conversation.getState().status).toBe("error");
    expect(conversation.getState().sessionId).toBeNull();
  });

  it("sets status error when the turn post fails", async () => {
    const { deps, postTurn, conversation } = harness();
    postTurn.mockRejectedValue(new Error("500"));
    await submitLearnerTurn("hello", deps);
    expect(conversation.getState().status).toBe("error");
  });
});
