import { expect, vi } from "vitest";
import { ERASURE_JOB_KIND, type ErasureJobPayload } from "../../ports/erasure-store.js";
import type { Job } from "../../ports/jobs.js";
import type { LogFields, Logger } from "../../ports/observability.js";
import { createTestApp, TEST_WEB_ORIGIN, type TestApp } from "../../test-support/app.js";
import { bodyOf, sendJson, type JsonResult } from "../../test-support/http.js";
import { OWNER_LEARNER, TEST_PASSWORD, tokenFor } from "../../test-support/tokens.js";
import { SESSION_COOKIE } from "../cookies.js";

export const FOREIGN_LEARNER = "learner-2";
export const DAY_MS = 24 * 60 * 60 * 1000;
export const START = new Date("2026-10-20T12:00:00.000Z");
export const ACCOUNT_KEYS = ["completedAt", "graceUntil", "id", "requestedAt", "scope", "status"];
export const THREAD_KEYS = [...ACCOUNT_KEYS, "threadId"].sort();
export const COMPLETION_KEYS = ["blobFailures", "blobs", "deleted", "erasureId", "shredded"];

export interface LogLine {
  readonly level: string;
  readonly fields: LogFields;
  readonly message: string;
}

const apps: TestApp[] = [];

/** Shuts down the apps a test file started. Each test file runs this after every test. */
export async function shutdownApps(): Promise<void> {
  vi.useRealTimers();
  await Promise.all(apps.splice(0).map((testApp) => testApp.root.shutdown()));
}

/** Grace is one day in these tests so the expiry cases are cheap to reach. */
export function setup(lines?: LogLine[]): TestApp {
  const testApp = createTestApp({
    env: { ERASURE_GRACE_DAYS: "1" },
    logger: lines === undefined ? undefined : recordingLogger(lines),
  });
  apps.push(testApp);
  return testApp;
}

function recordingLogger(lines: LogLine[]): Logger {
  const at =
    (level: string) =>
    (fields: LogFields, message: string): void => {
      lines.push({ level, fields, message });
    };
  return { debug: at("debug"), info: at("info"), warn: at("warn"), error: at("error") };
}

/**
 * The learner's id. Read it before an account erasure: that request revokes the learner's personal access token, so the
 * token no longer resolves afterwards.
 */
export async function ownerIdOf(
  testApp: TestApp,
  learner: string = OWNER_LEARNER,
): Promise<string> {
  const principal = await testApp.root.auth.resolvePrincipal(await tokenFor(testApp.app, learner));
  if (principal === undefined)
    throw new Error(`the token of ${learner} did not resolve to a principal`);
  return principal.userId;
}

/** A fresh browser session. Requests that revoke sessions leave the learner with none, so a new login is needed after them. */
export async function cookieFor(
  testApp: TestApp,
  learner: string = OWNER_LEARNER,
): Promise<string> {
  await tokenFor(testApp.app, learner);
  const login = await testApp.root.auth.login({
    email: `${learner}@example.test`,
    password: TEST_PASSWORD,
    ip: undefined,
    userAgent: undefined,
  });
  if (login.kind !== "ok") throw new Error(`login for ${learner} returned ${login.kind}`);
  return `${SESSION_COOKIE}=${login.sessionToken}`;
}

export function browser(cookie: string): Record<string, string> {
  return { cookie, origin: TEST_WEB_ORIGIN };
}

export function requestErasure(
  testApp: TestApp,
  cookie: string,
  body: unknown,
): Promise<JsonResult> {
  return sendJson(testApp.app, {
    method: "POST",
    path: "/v1/me/erase",
    body,
    anonymous: true,
    headers: browser(cookie),
  });
}

export function cancelErasure(
  testApp: TestApp,
  cookie: string,
  erasureId: string,
): Promise<JsonResult> {
  return sendJson(testApp.app, {
    method: "POST",
    path: `/v1/me/erase/${erasureId}/cancel`,
    anonymous: true,
    headers: browser(cookie),
  });
}

export function readErasure(
  testApp: TestApp,
  cookie: string,
  erasureId: string,
): Promise<JsonResult> {
  return sendJson(testApp.app, {
    method: "GET",
    path: `/v1/me/erase/${erasureId}`,
    anonymous: true,
    headers: browser(cookie),
  });
}

export async function requestAccountErasure(testApp: TestApp): Promise<string> {
  const res = await requestErasure(testApp, await cookieFor(testApp), { scope: "account" });
  expect(res.status).toBe(202);
  return String(bodyOf(res)["id"]);
}

export async function createThread(
  testApp: TestApp,
  learner: string = OWNER_LEARNER,
): Promise<string> {
  const res = await sendJson(testApp.app, {
    method: "POST",
    path: "/v1/threads",
    body: { goal: "Understand f(x)" },
    as: learner,
  });
  expect(res.status).toBeLessThan(300);
  return String(bodyOf(res)["id"]);
}

/** Runs the erase.scope job the way the worker would: the job row is built here, the registered handler does the rest. */
export function runErasureJob(
  testApp: TestApp,
  ownerId: string,
  erasureId: string,
): Promise<string | null> {
  const job: Job<ErasureJobPayload> = {
    id: `job-${erasureId}`,
    kind: ERASURE_JOB_KIND,
    ownerId,
    payload: { erasureId },
    attempt: 1,
    status: "running",
    progress: null,
    resultRef: null,
  };
  return testApp.root.erasure.handler(job, {
    signal: new AbortController().signal,
    progress: () => Promise.resolve(),
  });
}
