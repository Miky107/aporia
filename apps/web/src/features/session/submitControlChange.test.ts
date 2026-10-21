import { describe, expect, it, vi } from "vitest";

import { MOMENT_ID, SESSION_ID } from "../../test/fixtures";
import { createConversationStore } from "./conversation/conversationStore";
import { buildControlEvidence, submitControlChange } from "./submitControlChange";

const CHANGE = { momentId: MOMENT_ID, param: "n", value: 8 };

describe("submitControlChange", () => {
  it("posts a gesture utterance bound to the moment", async () => {
    const conversation = createConversationStore();
    conversation.getState().setSessionId(SESSION_ID);
    const postTurn = vi.fn().mockResolvedValue(undefined);

    await submitControlChange(CHANGE, { api: { postTurn }, conversation });

    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, buildControlEvidence(CHANGE, 0));
    expect(buildControlEvidence(CHANGE, 0)).toEqual({
      clientSeq: 0,
      modality: "gesture",
      lang: "en",
      fromMomentId: MOMENT_ID,
      gesture: { kind: "control_change", param: "n", value: 8 },
    });
    expect(conversation.getState().clientSeq).toBe(1);
  });

  it("tags the gesture with the learner's language", async () => {
    const conversation = createConversationStore();
    conversation.getState().setSessionId(SESSION_ID);
    const postTurn = vi.fn().mockResolvedValue(undefined);

    await submitControlChange(CHANGE, { api: { postTurn }, conversation, lang: "es" });

    expect(postTurn).toHaveBeenCalledWith(SESSION_ID, expect.objectContaining({ lang: "es" }));
  });

  it("does nothing before a session exists", async () => {
    const postTurn = vi.fn();
    await submitControlChange(CHANGE, {
      api: { postTurn },
      conversation: createConversationStore(),
    });
    expect(postTurn).not.toHaveBeenCalled();
  });

  it("never rejects when the request fails", async () => {
    const conversation = createConversationStore();
    conversation.getState().setSessionId(SESSION_ID);
    const postTurn = vi.fn().mockRejectedValue(new Error("offline"));
    await expect(
      submitControlChange(CHANGE, { api: { postTurn }, conversation }),
    ).resolves.toBeUndefined();
  });
});
