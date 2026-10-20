import { describe, expect, it } from "vitest";

import { recordingFetch } from "../../../test/fakes";
import { SESSION_ID } from "../../../test/fixtures";
import { ApiError } from "./http";
import { postTurn } from "./turns";
import type { UtteranceRequest } from "../contracts";

const UTTERANCE: UtteranceRequest = {
  clientSeq: 0,
  modality: "text",
  text: "hello",
  lang: "en",
  fromMomentId: null,
};

describe("postTurn", () => {
  it("posts the utterance to the session's turns", async () => {
    const { fetchImpl, calls } = recordingFetch(new Response(null, { status: 202 }));
    await postTurn(SESSION_ID, UTTERANCE, fetchImpl);
    expect(calls).toEqual([
      { url: `/api/v1/sessions/${SESSION_ID}/turns`, method: "POST", body: UTTERANCE },
    ]);
  });

  it("treats 409 as success because the clientSeq was already processed", async () => {
    const { fetchImpl } = recordingFetch(new Response(null, { status: 409 }));
    await expect(postTurn(SESSION_ID, UTTERANCE, fetchImpl)).resolves.toBeUndefined();
  });

  it("rejects other error statuses with ApiError", async () => {
    const { fetchImpl } = recordingFetch(new Response(null, { status: 500 }));
    await expect(postTurn(SESSION_ID, UTTERANCE, fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects an utterance that breaks the request schema", async () => {
    const { fetchImpl } = recordingFetch(new Response(null, { status: 202 }));
    await expect(
      postTurn(SESSION_ID, { ...UTTERANCE, clientSeq: -1 }, fetchImpl),
    ).rejects.toThrow();
  });
});
