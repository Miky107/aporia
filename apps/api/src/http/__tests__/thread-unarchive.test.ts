// Thread unarchive (ADR-024): the mirror of archive. An archived thread returns to the list with its title, language and
// content, and it accepts edits again. An active thread comes back unchanged. Another learner's thread answers 404.
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER } from "../../test-support/tokens.js";

const FOREIGN_LEARNER = "learner-2";

const roots: TestApp[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

type App = TestApp["app"];

function freshApp(): App {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return testApp.app;
}

async function createThread(app: App, goal: string, lang: string): Promise<string> {
  const result = await sendJson(app, {
    method: "POST",
    path: "/v1/threads",
    body: { goal, lang },
    as: OWNER_LEARNER,
  });
  return String(bodyOf(result).id);
}

async function archive(app: App, id: string, as: string = OWNER_LEARNER) {
  return sendJson(app, { method: "POST", path: `/v1/threads/${id}/archive`, as });
}

async function unarchive(app: App, id: string, as: string = OWNER_LEARNER) {
  return sendJson(app, { method: "POST", path: `/v1/threads/${id}/unarchive`, as });
}

async function listedIds(app: App, query = ""): Promise<string[]> {
  const result = await sendJson(app, {
    method: "GET",
    path: `/v1/threads${query}`,
    as: OWNER_LEARNER,
  });
  return (result.body as Array<{ id: string }>).map((thread) => thread.id);
}

describe("POST /v1/threads/{threadId}/unarchive", () => {
  it("restores an archived thread with its title and language and lists it again", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");
    await archive(app, id);
    expect(await listedIds(app)).not.toContain(id);

    const result = await unarchive(app, id);
    expect(result.status).toBe(200);
    expect(bodyOf(result)).toMatchObject({ id, title: "Integrals", lang: "en", state: "active" });
    expect(await listedIds(app)).toContain(id);
    expect(await listedIds(app, "?state=archived")).not.toContain(id);
  });

  it("accepts edits again after the thread is restored", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");
    await archive(app, id);
    await unarchive(app, id);

    const renamed = await sendJson(app, {
      method: "PATCH",
      path: `/v1/threads/${id}`,
      body: { title: "Límites" },
      as: OWNER_LEARNER,
    });
    expect(renamed.status).toBe(200);
    expect(bodyOf(renamed)).toMatchObject({ title: "Límites", state: "active" });
  });

  it("returns an active thread unchanged, so a repeated call is safe", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");

    const result = await unarchive(app, id);
    expect(result.status).toBe(200);
    expect(bodyOf(result)).toMatchObject({ id, title: "Integrals", lang: "en", state: "active" });
  });

  it("answers 404 to another learner and leaves the thread archived", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");
    await archive(app, id);

    expect((await unarchive(app, id, FOREIGN_LEARNER)).status).toBe(404);
    expect(await listedIds(app, "?state=archived")).toContain(id);
  });

  it("answers 404 to an unknown thread", async () => {
    const app = freshApp();
    const unknown = "00000000-0000-4000-8000-000000000000";
    expect((await unarchive(app, unknown)).status).toBe(404);
  });
});
