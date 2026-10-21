import { afterEach, describe, expect, it } from "vitest";
import type { TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson } from "../../test-support/http.js";
import { OWNER_LEARNER, TEST_PASSWORD } from "../../test-support/tokens.js";
import {
  browser,
  cancelErasure,
  COMPLETION_KEYS,
  cookieFor,
  createThread,
  FOREIGN_LEARNER,
  type LogLine,
  ownerIdOf,
  readErasure,
  requestAccountErasure,
  requestErasure,
  runErasureJob,
  setup,
  shutdownApps,
} from "./erasure.harness.js";

afterEach(shutdownApps);

/** Requests an account erasure and runs its job; `completed` holds the job's completion log lines. */
async function completedAccountErasure(): Promise<{
  readonly testApp: TestApp;
  readonly erasureId: string;
  readonly completed: readonly LogLine[];
}> {
  const lines: LogLine[] = [];
  const testApp = setup(lines);
  const ownerId = await ownerIdOf(testApp);
  const erasureId = await requestAccountErasure(testApp);
  const mark = lines.length;
  await expect(runErasureJob(testApp, ownerId, erasureId)).resolves.toBeNull();
  return {
    testApp,
    erasureId,
    completed: lines.slice(mark).filter((line) => line.message === "erasure.completed"),
  };
}

describe("the erase.scope job", () => {
  it("completes an account erasure: the account is gone, its tombstone is cleared, and a neighbour stays signed in", async () => {
    const { testApp, erasureId } = await completedAccountErasure();
    // The account's personal access token no longer resolves, so the owner cannot read the cleared tombstone.
    const gone = await sendJson(testApp.app, { method: "GET", path: `/v1/me/erase/${erasureId}` });
    expect(gone.status).toBe(401);
    const login = await testApp.root.auth.login({
      email: `${OWNER_LEARNER}@example.test`,
      password: TEST_PASSWORD,
      ip: undefined,
      userAgent: undefined,
    });
    expect(login.kind).not.toBe("ok");
    const neighbour = await cookieFor(testApp, FOREIGN_LEARNER);
    const kept = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/threads",
      anonymous: true,
      headers: browser(neighbour),
    });
    expect(kept.status).toBe(200);
  });

  it("writes one counts-only completion report that names the tombstone", async () => {
    const { erasureId, completed } = await completedAccountErasure();
    expect(completed).toHaveLength(1);
    expect(completed[0]?.level).toBe("info");
    expect(Object.keys(completed[0]?.fields ?? {}).sort()).toEqual(COMPLETION_KEYS);
    expect(completed[0]?.fields["erasureId"]).toBe(erasureId);
  });
});

describe("the erase.scope job reruns, logging and cancellation", () => {
  it("is a no-op on rerun", async () => {
    const lines: LogLine[] = [];
    const testApp = setup(lines);
    const ownerId = await ownerIdOf(testApp);
    const erasureId = await requestAccountErasure(testApp);
    await runErasureJob(testApp, ownerId, erasureId);
    const mark = lines.length;

    await expect(runErasureJob(testApp, ownerId, erasureId)).resolves.toBeNull();
    expect(lines.slice(mark).filter((line) => line.message === "erasure.completed")).toHaveLength(
      0,
    );
  });

  it("writes no account identifiers to the logs", async () => {
    const lines: LogLine[] = [];
    const testApp = setup(lines);
    const ownerId = await ownerIdOf(testApp);
    const erasureId = await requestAccountErasure(testApp);
    const mark = lines.length;
    await runErasureJob(testApp, ownerId, erasureId);
    const logged = JSON.stringify(lines.slice(mark));
    expect(logged).not.toContain(`${OWNER_LEARNER}@example.test`);
    expect(logged).not.toContain(ownerId);
  });

  it("skips a cancelled erasure", async () => {
    const lines: LogLine[] = [];
    const testApp = setup(lines);
    const ownerId = await ownerIdOf(testApp);
    const erasureId = await requestAccountErasure(testApp);
    const cookie = await cookieFor(testApp);
    expect((await cancelErasure(testApp, cookie, erasureId)).status).toBe(200);
    const mark = lines.length;

    await expect(runErasureJob(testApp, ownerId, erasureId)).resolves.toBeNull();
    expect(lines.slice(mark).filter((line) => line.message === "erasure.completed")).toHaveLength(
      0,
    );
    const status = await readErasure(testApp, cookie, erasureId);
    expect(bodyOf(status)).toMatchObject({ status: "cancelled" });
  });
});

describe("the erase.scope job for a thread", () => {
  it("completes a thread erasure: the target thread is gone, the other thread and the signed-in owner stay, and the logs carry counts and ids only", async () => {
    const lines: LogLine[] = [];
    const testApp = setup(lines);
    const ownerId = await ownerIdOf(testApp);
    const target = await createThread(testApp);
    const other = await createThread(testApp);
    const cookie = await cookieFor(testApp);
    const res = await requestErasure(testApp, cookie, { scope: "thread", threadId: target });
    expect(res.status).toBe(202);
    const erasureId = String(bodyOf(res)["id"]);
    const mark = lines.length;

    await expect(runErasureJob(testApp, ownerId, erasureId)).resolves.toBeNull();
    // Snapshot the job's own log lines before the reads below, whose access logs name the thread.
    const jobLines = lines.slice(mark);

    const gone = await sendJson(testApp.app, { method: "GET", path: `/v1/threads/${target}` });
    expect(gone.status).toBe(404);
    const kept = await sendJson(testApp.app, { method: "GET", path: `/v1/threads/${other}` });
    expect(kept.status).toBe(200);
    // Thread scope does not revoke the session: the owner stays signed in, and the completed tombstone has lost its owner.
    const signedIn = await sendJson(testApp.app, {
      method: "GET",
      path: "/v1/threads",
      anonymous: true,
      headers: browser(cookie),
    });
    expect(signedIn.status).toBe(200);
    expect((await readErasure(testApp, cookie, erasureId)).status).toBe(404);

    const completed = jobLines.filter((line) => line.message === "erasure.completed");
    expect(completed).toHaveLength(1);
    expect(Object.keys(completed[0]?.fields ?? {}).sort()).toEqual(COMPLETION_KEYS);
    expect(completed[0]?.fields["erasureId"]).toBe(erasureId);
    const deleted = completed[0]?.fields["deleted"] as Record<string, number> | undefined;
    expect(deleted?.["interaction.threads"]).toBe(1);
    for (const value of Object.values(deleted ?? {})) expect(typeof value).toBe("number");
    const logged = JSON.stringify(jobLines);
    expect(logged).not.toContain(`${OWNER_LEARNER}@example.test`);
    expect(logged).not.toContain(ownerId);
    expect(logged).not.toContain(target);
  });
});
