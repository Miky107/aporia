import { describe, expect, it } from "vitest";

import { jsonResponse } from "../../../test/fakes";
import { fetchSpy } from "../../../test/fetchSpy";
import { NOW, THREAD_ID } from "../../../test/fixtures";
import { ApiError } from "../../session/api/http";
import { patchThread, ThreadPatchSchema } from "./thread-lang";
import type { ThreadPatch } from "./thread-lang";

const THREAD = {
  id: THREAD_ID,
  title: "integrals",
  mode: "learn",
  state: "active",
  lang: "en",
  createdAt: NOW,
  updatedAt: NOW,
};

describe("patchThread", () => {
  it("patches the language alone, with credentials included, and returns the validated thread", async () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, { ...THREAD, lang: "es" }));
    const thread = await patchThread(THREAD_ID, { lang: "es" }, fetchImpl);
    expect(thread.lang).toBe("es");
    expect(sent).toEqual([
      {
        url: `/api/v1/threads/${THREAD_ID}`,
        method: "PATCH",
        body: { lang: "es" },
        credentials: "include",
      },
    ]);
  });

  it("sends the title trimmed together with the language", async () => {
    const { fetchImpl, sent } = fetchSpy(
      jsonResponse(200, { ...THREAD, title: "limits", lang: "en-GB" }),
    );
    await patchThread(THREAD_ID, { title: "  limits  ", lang: "en-GB" }, fetchImpl);
    expect(sent[0]?.body).toEqual({ title: "limits", lang: "en-GB" });
  });

  it("refuses an empty patch before calling the API", () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, THREAD));
    expect(() => patchThread(THREAD_ID, {}, fetchImpl)).toThrow();
    expect(sent).toHaveLength(0);
  });

  it("refuses a language that is not a BCP-47 tag and a field the API does not accept", () => {
    const { fetchImpl, sent } = fetchSpy(jsonResponse(200, THREAD));
    expect(() => patchThread(THREAD_ID, { lang: "English!" }, fetchImpl)).toThrow();
    expect(() =>
      patchThread(THREAD_ID, { state: "archived" } as unknown as ThreadPatch, fetchImpl),
    ).toThrow();
    expect(sent).toHaveLength(0);
  });

  it("maps a 409 from an archived thread to ApiError", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(409, {}));
    await expect(patchThread(THREAD_ID, { lang: "es" }, fetchImpl)).rejects.toBeInstanceOf(
      ApiError,
    );
  });

  it("maps a 404 to ApiError with the status kept", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(404, {}));
    await expect(patchThread(THREAD_ID, { lang: "es" }, fetchImpl)).rejects.toMatchObject({
      status: 404,
    });
  });

  it("rejects a response that does not match the thread schema", async () => {
    const { fetchImpl } = fetchSpy(jsonResponse(200, { id: "no-es-uuid" }));
    await expect(patchThread(THREAD_ID, { lang: "es" }, fetchImpl)).rejects.toThrow();
  });
});

describe("patchThread: stance", () => {
  it("pins a stance or hands it back with auto", async () => {
    const { fetchImpl, sent } = fetchSpy(
      jsonResponse(200, { ...THREAD, mode: "debug", modeSource: "person" }),
    );
    const thread = await patchThread(THREAD_ID, { mode: "debug" }, fetchImpl);
    expect(thread.modeSource).toBe("person");
    expect(sent[0]?.body).toEqual({ mode: "debug" });
    expect(ThreadPatchSchema.parse({ mode: "auto" })).toEqual({ mode: "auto" });
    expect(() =>
      patchThread(THREAD_ID, { mode: "chat" } as unknown as ThreadPatch, fetchImpl),
    ).toThrow();
  });
});
