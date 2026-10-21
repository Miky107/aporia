import { describe, expect, it } from "vitest";

import { jsonResponse, recordingFetch } from "../../../test/fakes";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "./http";
import {
  archiveThread,
  createThread,
  getThread,
  listThreads,
  renameThread,
  unarchiveThread,
} from "./threads";

const THREAD = {
  id: THREAD_ID,
  title: "integrals",
  mode: "learn",
  state: "active",
  createdAt: NOW,
  updatedAt: NOW,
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

describe("listThreads", () => {
  it("gets the list and validates every thread in it", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, [THREAD]));
    const threads = await listThreads(fetchImpl);
    expect(threads).toHaveLength(1);
    expect(calls).toEqual([{ url: "/api/v1/threads", method: "GET", body: undefined }]);
  });

  it("rejects a list that contains a malformed thread", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(200, [{ id: "no-es-uuid" }]));
    await expect(listThreads(fetchImpl)).rejects.toThrow();
  });
});

describe("getThread", () => {
  it("gets one thread by its encoded id", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, THREAD));
    const thread = await getThread(THREAD_ID, fetchImpl);
    expect(thread.title).toBe("integrals");
    expect(calls).toEqual([
      { url: `/api/v1/threads/${THREAD_ID}`, method: "GET", body: undefined },
    ]);
  });
});

describe("renameThread", () => {
  it("patches the trimmed title", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, { ...THREAD, title: "limits" }));
    const thread = await renameThread(THREAD_ID, "  limits  ", fetchImpl);
    expect(thread.title).toBe("limits");
    expect(calls).toEqual([
      { url: `/api/v1/threads/${THREAD_ID}`, method: "PATCH", body: { title: "limits" } },
    ]);
  });

  it("refuses a blank title before calling the API", () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, THREAD));
    expect(() => renameThread(THREAD_ID, "   ", fetchImpl)).toThrow();
    expect(calls).toHaveLength(0);
  });

  it("rejects a 409 from an archived thread", async () => {
    const { fetchImpl } = recordingFetch(jsonResponse(409, {}));
    await expect(renameThread(THREAD_ID, "limits", fetchImpl)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("archiveThread", () => {
  it("posts to the archive path and returns the archived thread", async () => {
    const { fetchImpl, calls } = recordingFetch(
      jsonResponse(200, { ...THREAD, state: "archived" }),
    );
    const thread = await archiveThread(THREAD_ID, fetchImpl);
    expect(thread.state).toBe("archived");
    expect(calls).toEqual([
      { url: `/api/v1/threads/${THREAD_ID}/archive`, method: "POST", body: undefined },
    ]);
  });
});

describe("unarchiveThread", () => {
  it("posts to the unarchive path and returns the active thread", async () => {
    const { fetchImpl, calls } = recordingFetch(jsonResponse(200, THREAD));
    const thread = await unarchiveThread(THREAD_ID, fetchImpl);
    expect(thread.state).toBe("active");
    expect(calls).toEqual([
      { url: `/api/v1/threads/${THREAD_ID}/unarchive`, method: "POST", body: undefined },
    ]);
  });
});
