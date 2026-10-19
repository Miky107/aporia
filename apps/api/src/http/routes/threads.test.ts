import { describe, expect, it } from "vitest";
import { createTestApp } from "../../test-support/fixtures.js";
import { bodyOf } from "../../test-support/scenario.js";
import { sendJson } from "../../test-support/http.js";

describe("thread routes", () => {
  it("creates a thread with the default language and returns 201", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Entender la derivada" } });
    expect(res.status).toBe(201);
    expect(res.contentType).toContain("application/json");
    expect(bodyOf(res)).toMatchObject({ rootGoalNodeId: `g_${String(bodyOf(res).id)}`, state: expect.any(String) as unknown });
  });

  it("lists the owner's threads", async () => {
    const { app } = createTestApp();
    const created = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Límites" } });
    const res = await sendJson(app, { method: "GET", path: "/v1/threads" });
    expect(res.status).toBe(200);
    expect(res.body).toEqual([expect.objectContaining({ id: bodyOf(created).id }) as unknown]);
  });

  it("rejects an unknown state filter with a query issue", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/threads?state=bogus" });
    expect(res.status).toBe(400);
    expect((res.body as { errors: { source: string }[] }).errors[0]?.source).toBe("query");
  });

  it.each([
    ["a missing goal", {}],
    ["a blank goal", { goal: "   " }],
    ["a language code shorter than two characters", { goal: "x", lang: "e" }],
  ])("rejects a create body with %s", async (_label, body) => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "POST", path: "/v1/threads", body });
    expect(res.status).toBe(400);
    expect((res.body as { errors: { source: string }[] }).errors[0]?.source).toBe("body");
  });

  it("returns the notebook of an owned thread", async () => {
    const { app } = createTestApp();
    const created = await sendJson(app, { method: "POST", path: "/v1/threads", body: { goal: "Funciones" } });
    const res = await sendJson(app, { method: "GET", path: `/v1/threads/${String(bodyOf(created).id)}/notebook` });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ discovered: [] });
  });

  it("returns 404 for an unknown thread notebook", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/threads/00000000-0000-4000-8000-0000000000ff/notebook" });
    expect(res.status).toBe(404);
    expect(res.contentType).toContain("application/problem+json");
  });

  it("rejects a non-uuid thread id in the path", async () => {
    const { app } = createTestApp();
    const res = await sendJson(app, { method: "GET", path: "/v1/threads/nope/notebook" });
    expect(res.status).toBe(400);
    expect((res.body as { errors: { source: string }[] }).errors[0]?.source).toBe("path");
  });
});
