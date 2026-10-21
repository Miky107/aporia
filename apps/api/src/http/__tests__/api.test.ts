import { GUARDRAILS } from "@aporia/core/generated";
import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { createThreadAndSession, postTurn, utteranceBody } from "../../test-support/scenario.js";

let current: TestApp | undefined;
const boot = (options: Parameters<typeof createTestApp>[0] = {}): TestApp =>
  (current = createTestApp(options));
afterEach(async () => {
  await current?.root.shutdown();
  current = undefined;
});

describe("threads", () => {
  it("creates, lists and scopes threads per learner", async () => {
    const { app } = boot();
    const created = await sendJson(app, {
      method: "POST",
      path: "/v1/threads",
      body: { goal: "Understand f(x)" },
    });
    expect(created.status).toBe(201);
    expect(created.contentType).toContain("application/json");
    const mine = await sendJson(app, { method: "GET", path: "/v1/threads" });
    expect(mine.body).toHaveLength(1);
    const other = await sendJson(app, { method: "GET", path: "/v1/threads", as: "learner-2" });
    expect(other.body).toEqual([]);
  });

  it("rejects an empty or overlong goal and an unknown state filter with problem+json", async () => {
    const { app } = boot();
    for (const body of [{ goal: "   " }, { goal: "x".repeat(501) }, {}]) {
      const res = await sendJson(app, { method: "POST", path: "/v1/threads", body });
      expect(res.status).toBe(400);
      expect(res.contentType).toContain("application/problem+json");
    }
    expect((await sendJson(app, { method: "GET", path: "/v1/threads?state=nope" })).status).toBe(
      400,
    );
  });

  it("returns the notebook of an owned thread and 404 for a foreign one", async () => {
    const { app } = boot();
    const { threadId } = await createThreadAndSession(app);
    expect(
      (await sendJson(app, { method: "GET", path: `/v1/threads/${threadId}/notebook` })).status,
    ).toBe(200);
    expect(
      (
        await sendJson(app, {
          method: "GET",
          path: `/v1/threads/${threadId}/notebook`,
          as: "learner-2",
        })
      ).status,
    ).toBe(404);
  });
});

describe("sessions and turns", () => {
  it("accepts a turn with 202 and replays an identical duplicate", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    expect((await postTurn(app, sessionId, utteranceBody(1))).status).toBe(202);
    expect((await postTurn(app, sessionId, utteranceBody(1))).status).toBe(202);
  });

  it("answers 409 for a conflicting duplicate clientSeq", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    await postTurn(app, sessionId, utteranceBody(1));
    const res = await postTurn(app, sessionId, utteranceBody(1, { text: "otra cosa" }));
    expect(res.status).toBe(409);
  });

  it("rejects an overlong utterance and a foreign session", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    expect(
      (await postTurn(app, sessionId, utteranceBody(2, { text: "x".repeat(4001) }))).status,
    ).toBe(400);
    expect((await postTurn(app, sessionId, utteranceBody(3), "learner-2")).status).toBe(404);
  });

  it("answers 404 when the session does not exist", async () => {
    const { app } = boot();
    const res = await sendJson(app, {
      method: "POST",
      path: "/v1/threads/00000000-0000-4000-8000-000000000000/sessions",
    });
    expect(res.status).toBe(404);
  });
});

describe("moments", () => {
  it("answers 404 for an unknown moment on focus and pin", async () => {
    const { app } = boot();
    const { sessionId } = await createThreadAndSession(app);
    const momentId = "00000000-0000-4000-8000-000000000001";
    expect(
      (
        await sendJson(app, {
          method: "POST",
          path: `/v1/sessions/${sessionId}/moments/${momentId}/focus`,
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await sendJson(app, {
          method: "POST",
          path: `/v1/sessions/${sessionId}/moments/${momentId}/pin`,
          body: { name: "x" },
        })
      ).status,
    ).toBe(404);
  });
});

describe("me", () => {
  it("lists consents, accepts export, and rejects an unknown erasure scope", async () => {
    // Erasure requests need a browser session, so their accepted scopes are covered in erasure.test.ts.
    const { app } = boot();
    expect((await sendJson(app, { method: "GET", path: "/v1/me/consents" })).status).toBe(200);
    expect((await sendJson(app, { method: "POST", path: "/v1/me/export" })).status).toBe(202);
    expect(
      (await sendJson(app, { method: "POST", path: "/v1/me/erase", body: { scope: "nope" } }))
        .status,
    ).toBe(400);
  });
});

describe("settings/providers", () => {
  const publicHost = (): Promise<readonly string[]> => Promise.resolve(["93.184.216.34"]);
  const put = (app: TestApp["app"], body: unknown) =>
    sendJson(app, { method: "PUT", path: "/v1/settings/providers", body });

  it("stores a credential, with or without an https base url", async () => {
    const { app } = boot({ resolveHost: publicHost });
    expect((await put(app, { provider: "openai", apiKey: "sk-test" })).status).toBe(204);
    expect(
      (await put(app, { provider: "custom", apiKey: "k", baseUrl: "https://llm.example.com/v1" }))
        .status,
    ).toBe(204);
  });

  it("refuses plain http and a private target with 422", async () => {
    const { app } = boot({ resolveHost: publicHost });
    const plain = await put(app, {
      provider: "custom",
      apiKey: "k",
      baseUrl: "http://llm.example.com",
    });
    expect(plain.status).toBe(422);
    expect(plain.contentType).toContain("application/problem+json");
    const blocked = await put(app, {
      provider: "custom",
      apiKey: "k",
      baseUrl: "https://127.0.0.1/v1",
    });
    expect(blocked.status).toBe(422);
    expect(blocked.contentType).toContain("application/problem+json");
  });

  it("rejects a hostname that resolves to a private address", async () => {
    const { app } = boot({ resolveHost: () => Promise.resolve(["10.0.0.5"]) });
    expect(
      (await put(app, { provider: "custom", apiKey: "k", baseUrl: "https://sneaky.example.com" }))
        .status,
    ).toBe(422);
  });
});

describe("auth", () => {
  it.each([["missing token", { anonymous: true }, 401]])("%s", async (_name, extra, status) => {
    const { app } = boot();
    expect((await sendJson(app, { method: "GET", path: "/v1/threads", ...extra })).status).toBe(
      status,
    );
  });

  it("rejects a JWT, an unknown personal token and a session token sent as bearer", async () => {
    const { app } = boot();
    const tokens = [
      "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJsZWFybmVyLTEifQ.c2lnbmF0dXJl",
      `apt_${"a".repeat(43)}`,
      `aps_${"b".repeat(43)}`,
    ];
    for (const token of tokens) {
      const res = await app.request("/v1/threads", {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(res.status).toBe(401);
      expect(res.headers.get("content-type")).toContain("application/problem+json");
    }
  });
});

describe("limits", () => {
  it("answers 413 above the body limit", async () => {
    const { app } = boot();
    const res = await sendJson(app, {
      method: "POST",
      path: "/v1/threads",
      rawBody: JSON.stringify({ goal: "x".repeat(20_000) }),
    });
    expect(res.status).toBe(413);
    expect(bodyOf(res).status).toBe(413);
  });

  it("answers 429 with retry-after once the learner bucket is spent", async () => {
    const { app } = boot();
    const capacity = GUARDRAILS.rateLimit.perUser.perMinute;
    const statuses: number[] = [];
    for (let i = 0; i < capacity + 5; i += 1)
      statuses.push((await sendJson(app, { method: "GET", path: "/v1/threads" })).status);
    expect(statuses).toContain(429);
    expect(statuses.slice(0, capacity).every((s) => s === 200)).toBe(true);
    const limited = await sendJson(app, { method: "GET", path: "/v1/threads" });
    expect(limited.headers.get("retry-after")).not.toBeNull();
  });
});

describe("thread lifecycle", () => {
  it("reads, renames and archives an owned thread, and answers 404 to another learner", async () => {
    const { app } = boot();
    const { threadId } = await createThreadAndSession(app);
    const read = await sendJson(app, { method: "GET", path: `/v1/threads/${threadId}` });
    expect(read.status).toBe(200);
    expect(read.body).toMatchObject({ id: threadId, state: "active" });
    expect(typeof (read.body as { updatedAt: unknown }).updatedAt).toBe("string");

    const renamed = await sendJson(app, {
      method: "PATCH",
      path: `/v1/threads/${threadId}`,
      body: { title: "  Límites  " },
    });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toMatchObject({ id: threadId, title: "Límites" });

    expect(
      (await sendJson(app, { method: "GET", path: `/v1/threads/${threadId}`, as: "learner-2" }))
        .status,
    ).toBe(404);
    expect(
      (
        await sendJson(app, {
          method: "PATCH",
          path: `/v1/threads/${threadId}`,
          body: { title: "Mine" },
          as: "learner-2",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await sendJson(app, {
          method: "POST",
          path: `/v1/threads/${threadId}/archive`,
          as: "learner-2",
        })
      ).status,
    ).toBe(404);

    const archived = await sendJson(app, {
      method: "POST",
      path: `/v1/threads/${threadId}/archive`,
    });
    expect(archived.status).toBe(200);
    expect(archived.body).toMatchObject({ id: threadId, state: "archived" });
    expect(
      (await sendJson(app, { method: "POST", path: `/v1/threads/${threadId}/archive` })).status,
    ).toBe(200);
    expect((await sendJson(app, { method: "GET", path: "/v1/threads" })).body).toEqual([]);
    expect((await sendJson(app, { method: "GET", path: `/v1/threads/${threadId}` })).status).toBe(
      200,
    );
  });
});

describe("thread title validation and session lifecycle", () => {
  it("rejects an invalid title with problem+json and refuses to rename an archived thread", async () => {
    const { app } = boot();
    const { threadId } = await createThreadAndSession(app);
    for (const body of [{ title: "   " }, { title: "x".repeat(81) }, {}]) {
      const res = await sendJson(app, { method: "PATCH", path: `/v1/threads/${threadId}`, body });
      expect(res.status).toBe(400);
      expect(res.contentType).toContain("application/problem+json");
    }
    await sendJson(app, { method: "POST", path: `/v1/threads/${threadId}/archive` });
    const late = await sendJson(app, {
      method: "PATCH",
      path: `/v1/threads/${threadId}`,
      body: { title: "Too late" },
    });
    expect(late.status).toBe(409);
  });

  it("lists the sessions of a thread, ends an open session and refuses turns once it has ended", async () => {
    const { app } = boot();
    const { threadId, sessionId } = await createThreadAndSession(app);
    expect(await postTurn(app, sessionId, utteranceBody(1))).toMatchObject({ status: 202 });

    const listed = await sendJson(app, { method: "GET", path: `/v1/threads/${threadId}/sessions` });
    expect(listed.status).toBe(200);
    expect(listed.body).toEqual([
      expect.objectContaining({ id: sessionId, threadId, endedAt: null }),
    ]);

    const ended = await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/end` });
    expect(ended.status).toBe(200);
    expect(bodyOf(ended)).toMatchObject({ id: sessionId });
    expect(typeof bodyOf(ended).endedAt).toBe("string");
    expect(
      (await sendJson(app, { method: "POST", path: `/v1/sessions/${sessionId}/end` })).status,
    ).toBe(409);

    expect((await postTurn(app, sessionId, utteranceBody(2))).status).toBe(409);
    expect((await postTurn(app, sessionId, utteranceBody(1))).status).toBe(202);
  });
});

describe("session owner scoping", () => {
  it("keeps the session lists and the end operation owner-scoped", async () => {
    const { app } = boot();
    const { threadId, sessionId } = await createThreadAndSession(app);
    expect(
      (
        await sendJson(app, {
          method: "GET",
          path: `/v1/threads/${threadId}/sessions`,
          as: "learner-2",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await sendJson(app, {
          method: "POST",
          path: `/v1/sessions/${sessionId}/end`,
          as: "learner-2",
        })
      ).status,
    ).toBe(404);
  });
});
