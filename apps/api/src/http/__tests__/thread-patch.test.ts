// Thread patch (ADR-024, ADR-035): a title, a language, a stance, or several. The language is stored, not just echoed
// back; the stance is sticky. An archived thread refuses every change and any new session with a 409, and another
// learner's thread answers 404.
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

async function createThread(app: App, goal: string, lang?: string): Promise<string> {
  const body = lang === undefined ? { goal } : { goal, lang };
  const result = await sendJson(app, {
    method: "POST",
    path: "/v1/threads",
    body,
    as: OWNER_LEARNER,
  });
  return String(bodyOf(result).id);
}

async function patch(app: App, id: string, body: unknown, as: string = OWNER_LEARNER) {
  return sendJson(app, { method: "PATCH", path: `/v1/threads/${id}`, body, as });
}

async function readThread(app: App, id: string): Promise<Record<string, unknown>> {
  return bodyOf(
    await sendJson(app, { method: "GET", path: `/v1/threads/${id}`, as: OWNER_LEARNER }),
  );
}

async function archive(app: App, id: string): Promise<void> {
  await sendJson(app, { method: "POST", path: `/v1/threads/${id}/archive`, as: OWNER_LEARNER });
}

describe("PATCH /v1/threads/{threadId}", () => {
  it("sets the language alone and keeps the title", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals");

    const result = await patch(app, id, { lang: "es-MX" });
    expect(result.status).toBe(200);
    expect(bodyOf(result)).toMatchObject({ id, title: "Integrals", lang: "es-MX" });
    expect(await readThread(app, id)).toMatchObject({ lang: "es-MX", title: "Integrals" });
  });

  it("renames and sets the language in one patch", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");

    const result = await patch(app, id, { title: "  Límites  ", lang: "es" });
    expect(result.status).toBe(200);
    expect(bodyOf(result)).toMatchObject({ title: "Límites", lang: "es" });
  });

  it("refuses an empty patch, an unknown field or a malformed language as invalid", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals");
    const bodies = [
      {},
      { title: "x", state: "archived" },
      { lang: "English" },
      { lang: "" },
      { lang: "x".repeat(36) },
    ];

    for (const body of bodies) {
      const result = await patch(app, id, body);
      expect(result.status).toBe(400);
      expect(result.contentType).toContain("application/problem+json");
    }
    expect(await readThread(app, id)).toMatchObject({
      title: "Integrals",
      lang: null,
      state: "active",
    });
  });
});

describe("PATCH /v1/threads/{threadId} archived threads and ownership", () => {
  it("refuses a title or language change on an archived thread with a conflict", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");
    await archive(app, id);

    for (const body of [{ lang: "fr" }, { title: "Too late", lang: "fr" }]) {
      expect((await patch(app, id, body)).status).toBe(409);
    }
    expect(await readThread(app, id)).toMatchObject({
      title: "Integrals",
      lang: "en",
      state: "archived",
    });
  });

  it("refuses a new session on an archived thread with a conflict", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");
    await archive(app, id);

    const started = await sendJson(app, {
      method: "POST",
      path: `/v1/threads/${id}/sessions`,
      as: OWNER_LEARNER,
    });
    expect(started.status).toBe(409);
  });

  it("answers 404 to another learner's patch and leaves the thread alone", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals", "en");

    expect((await patch(app, id, { lang: "fr" }, FOREIGN_LEARNER)).status).toBe(404);
    expect(await readThread(app, id)).toMatchObject({ lang: "en" });
  });
});

describe("PATCH /v1/threads/{threadId} stance (ADR-035)", () => {
  it("starts pending and keeps the person's stance until they hand it back", async () => {
    const app = freshApp();
    const id = await createThread(app, "Why does my build fail on CI?");
    expect(await readThread(app, id)).toMatchObject({ mode: "learn", modeSource: "pending" });

    const chosen = await patch(app, id, { mode: "debug" });
    expect(chosen.status).toBe(200);
    expect(bodyOf(chosen)).toMatchObject({ mode: "debug", modeSource: "person" });
    expect(await readThread(app, id)).toMatchObject({ mode: "debug", modeSource: "person" });

    const handed = await patch(app, id, { mode: "auto" });
    expect(bodyOf(handed)).toMatchObject({ mode: "debug", modeSource: "inferred" });
  });

  it("refuses an unknown stance and a stance change on an archived thread", async () => {
    const app = freshApp();
    const id = await createThread(app, "Integrals");
    expect((await patch(app, id, { mode: "guided" })).status).toBe(400);
    await archive(app, id);
    expect((await patch(app, id, { mode: "studio" })).status).toBe(409);
  });
});
