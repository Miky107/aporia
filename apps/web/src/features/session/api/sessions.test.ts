import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { SESSION_ID, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "./http";
import { createSession } from "./sessions";

const SESSION_BODY = { sessionId: SESSION_ID, streamUrl: `/api/v1/sessions/${SESSION_ID}/events` };

describe("createSession", () => {
  it("posts to the thread's sessions and returns the stream url", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(201, SESSION_BODY));
    const session = await createSession(THREAD_ID, fetchImpl);
    expect(session).toEqual(SESSION_BODY);
    expect(calls).toEqual([
      { url: `/api/v1/threads/${THREAD_ID}/sessions`, method: "POST", body: undefined },
    ]);
  });

  it("rejects a status other than 201", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(404, {}));
    await expect(createSession(THREAD_ID, fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects a session id that is not a uuid", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(201, { sessionId: "x", streamUrl: "/s" }));
    await expect(createSession(THREAD_ID, fetchImpl)).rejects.toThrow();
  });
});
