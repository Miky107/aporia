// Slow-layer routes (ADR-029): the frame reads a layer's checked code by its sandbox ref, never cached and only as
// its learner, and reports at most one catalog.gap per layer to the layer's session.
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { silentLogger } from "../../adapters/logging/silent-logger.js";
import { systemClock } from "../../adapters/system/clock.js";
import { uuidGenerator } from "../../adapters/system/ids.js";
import { createMemoryPersistence } from "../../infrastructure/memory/persistence.js";
import type { Persistence } from "../../ports/persistence.js";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { sendJson } from "../../test-support/http.js";
import { SANDBOX_CODE, SANDBOX_CONCEPT, seedSandbox } from "../../test-support/sandbox-fixtures.js";

const FOREIGN_LEARNER = "learner-2";

const roots: TestApp[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((testApp) => testApp.root.shutdown()));
});

function freshWorld(): { app: TestApp["app"]; persistence: Persistence } {
  const persistence = createMemoryPersistence({
    clock: systemClock,
    ids: uuidGenerator,
    logger: silentLogger,
  });
  const testApp = createTestApp({ persistence });
  roots.push(testApp);
  return { app: testApp.app, persistence };
}

const gapsOf = async (persistence: Persistence, sessionId: string) =>
  (await persistence.events.after(sessionId, -1, 100)).filter(
    (event) => event.event === "catalog.gap",
  );

describe("GET /v1/sandboxes/{sandboxRef}", () => {
  it("returns the owner's layer under the model-json-v1 contract, never cached", async () => {
    const world = freshWorld();
    const seeded = await seedSandbox(world);
    const res = await sendJson(world.app, {
      method: "GET",
      path: `/v1/sandboxes/${seeded.sandboxRef}`,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.body).toEqual({
      sandboxRef: seeded.sandboxRef,
      momentId: seeded.momentId,
      kind: "svg",
      code: SANDBOX_CODE,
      contract: "model-json-v1",
    });
  });

  it("answers 404 for an unknown ref and for another learner's layer", async () => {
    const world = freshWorld();
    const seeded = await seedSandbox(world);
    const unknown = await sendJson(world.app, {
      method: "GET",
      path: `/v1/sandboxes/${randomUUID()}`,
    });
    expect(unknown.status).toBe(404);
    const foreign = await sendJson(world.app, {
      method: "GET",
      path: `/v1/sandboxes/${seeded.sandboxRef}`,
      as: FOREIGN_LEARNER,
    });
    expect(foreign.status).toBe(404);
    expect(JSON.stringify(foreign.body)).not.toContain(SANDBOX_CODE);
  });
});

describe("POST /v1/sandboxes/{sandboxRef}/gap", () => {
  it("appends one catalog.gap to the layer's session, however often the frame reports", async () => {
    const world = freshWorld();
    const seeded = await seedSandbox(world);
    const report = {
      method: "POST",
      path: `/v1/sandboxes/${seeded.sandboxRef}/gap`,
      body: { reason: "threw on load" },
    };
    expect((await sendJson(world.app, report)).status).toBe(204);
    expect((await sendJson(world.app, report)).status).toBe(204);
    const gaps = await gapsOf(world.persistence, seeded.sessionId);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({
      event: "catalog.gap",
      data: {
        concept: SANDBOX_CONCEPT,
        wanted: "slow layer: threw on load",
        turnId: seeded.turnId,
      },
    });
  });

  it("answers 404 for another learner's layer and records nothing", async () => {
    const world = freshWorld();
    const seeded = await seedSandbox(world);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/sandboxes/${seeded.sandboxRef}/gap`,
      body: { reason: "threw on load" },
      as: FOREIGN_LEARNER,
    });
    expect(res.status).toBe(404);
    expect(await gapsOf(world.persistence, seeded.sessionId)).toHaveLength(0);
  });

  it("rejects a reason over 300 characters", async () => {
    const world = freshWorld();
    const seeded = await seedSandbox(world);
    const res = await sendJson(world.app, {
      method: "POST",
      path: `/v1/sandboxes/${seeded.sandboxRef}/gap`,
      body: { reason: "x".repeat(301) },
    });
    expect(res.status).toBe(400);
  });
});
