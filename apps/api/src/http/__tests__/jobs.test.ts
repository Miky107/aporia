import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { createTestApp, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER, tokenFor } from "../../test-support/tokens.js";

const FOREIGN_LEARNER = "learner-2";
const MARKER = "payload-marker-7f3a";

async function waitForStatus(
  testApp: TestApp,
  ownerId: string,
  jobId: string,
  status: string,
): Promise<void> {
  const deadline = Date.now() + 2_000;
  while (Date.now() < deadline) {
    const job = await testApp.root.jobs.get(ownerId, jobId);
    if (job?.status === status) return;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error(`job ${jobId} did not reach ${status}`);
}

const apps: TestApp[] = [];

async function setup(): Promise<{ readonly testApp: TestApp; readonly ownerId: string }> {
  const testApp = createTestApp();
  apps.push(testApp);
  const principal = await testApp.root.auth.resolvePrincipal(
    await tokenFor(testApp.app, OWNER_LEARNER),
  );
  if (principal === undefined) throw new Error("the owner's token did not resolve to a principal");
  return { testApp, ownerId: principal.userId };
}

describe("job routes", () => {
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((testApp) => testApp.root.shutdown()));
  });

  it("returns the owner's job without its payload", async () => {
    const { testApp, ownerId } = await setup();
    const job = await testApp.root.jobs.enqueue("route.view", ownerId, { marker: MARKER });
    const res = await sendJson(testApp.app, { method: "GET", path: `/v1/jobs/${job.id}` });
    expect(res.status).toBe(200);
    expect(bodyOf(res)).toMatchObject({
      id: job.id,
      kind: "route.view",
      status: "queued",
      attempt: 0,
    });
    expect(bodyOf(res)).not.toHaveProperty("payload");
    expect(JSON.stringify(res.body)).not.toContain(MARKER);
  });

  it("answers 404 for an unknown job and for another learner's job", async () => {
    const { testApp, ownerId } = await setup();
    const job = await testApp.root.jobs.enqueue("route.view", ownerId, {});
    const unknown = await sendJson(testApp.app, {
      method: "GET",
      path: `/v1/jobs/${randomUUID()}`,
    });
    expect(unknown.status).toBe(404);
    const foreign = await sendJson(testApp.app, {
      method: "GET",
      path: `/v1/jobs/${job.id}`,
      as: FOREIGN_LEARNER,
    });
    expect(foreign.status).toBe(404);
  });

  it("cancels a queued job with 202", async () => {
    const { testApp, ownerId } = await setup();
    const job = await testApp.root.jobs.enqueue("route.cancel", ownerId, {});
    const res = await sendJson(testApp.app, { method: "DELETE", path: `/v1/jobs/${job.id}` });
    expect(res.status).toBe(202);
    expect(bodyOf(res)).toMatchObject({ id: job.id, status: "cancelled" });
  });

  it("answers 404 when cancelling an unknown job", async () => {
    const { testApp } = await setup();
    const res = await sendJson(testApp.app, { method: "DELETE", path: `/v1/jobs/${randomUUID()}` });
    expect(res.status).toBe(404);
  });

  it("answers 409 when cancelling a job that already succeeded", async () => {
    const { testApp, ownerId } = await setup();
    testApp.root.worker.register("route.finish", () => Promise.resolve("done"));
    testApp.root.worker.start();
    const job = await testApp.root.jobs.enqueue("route.finish", ownerId, {});
    await waitForStatus(testApp, ownerId, job.id, "succeeded");
    const res = await sendJson(testApp.app, { method: "DELETE", path: `/v1/jobs/${job.id}` });
    expect(res.status).toBe(409);
    expect(bodyOf(res).type).toContain("job-finished");
  });
});
