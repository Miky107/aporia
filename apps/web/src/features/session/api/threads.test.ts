import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "./http";
import { createThread } from "./threads";

const THREAD = {
  id: THREAD_ID,
  title: "integrals",
  mode: "learn",
  state: "active",
  createdAt: NOW,
};

describe("createThread", () => {
  it("posts the goal and lang and returns the validated thread", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(201, THREAD));
    const thread = await createThread({ goal: "integrals", lang: "en" }, fetchImpl);
    expect(thread.id).toBe(THREAD_ID);
    expect(calls).toEqual([
      { url: "/api/v1/threads", method: "POST", body: { goal: "integrals", lang: "en" } },
    ]);
  });

  it("rejects a status other than 201", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, THREAD));
    await expect(createThread({ goal: "x" }, fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });

  it("rejects a response that does not match the thread schema", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(201, { id: "no-es-uuid" }));
    await expect(createThread({ goal: "x" }, fetchImpl)).rejects.toThrow();
  });
});
