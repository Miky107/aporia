import { randomUUID } from "node:crypto";
import type { AporiaClient } from "../client";
import { requireRow } from "../repositories/_shared/rows";
import type { Thread } from "../repositories/ports/contract-types";
import type { Repositories } from "../repositories/ports/repositories";
import type { Session } from "../repositories/ports/session-repository";
import { learners } from "../schema/learner/learners";

export async function seedLearner(admin: AporiaClient): Promise<string> {
  const rows = await admin.db
    .insert(learners)
    .values({ userId: randomUUID() })
    .returning({ id: learners.id });
  return requireRow(rows, "learner").id;
}

// Random valid ULID: "01" + 24 hex digits (hex letters A-F are inside the Crockford alphabet).
// Random ids keep suites that share one container from colliding on events.id.
export function newTestUlid(): string {
  return `01${randomUUID().replace(/-/g, "").slice(0, 24).toUpperCase()}`;
}

// Time-ordered ULID: 12 hex digits of the wall clock plus a per-process counter keep ids sorted by creation,
// like a monotonic ULID generator, so replay-by-id tests see the append order.
let orderedCounter = 0;
export function newOrderedTestUlid(): string {
  orderedCounter += 1;
  const time = Date.now().toString(16).toUpperCase().padStart(12, "0");
  const seq = orderedCounter.toString(16).toUpperCase().padStart(6, "0");
  return `${time}${seq}${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

export function startThread(repos: Repositories, learnerId: string, title = "Test thread"): Promise<Thread> {
  return repos.threads.create(learnerId, {
    title,
    mode: "learn",
    contractId: null,
    experimentArm: null,
  });
}

export function startSession(repos: Repositories, learnerId: string, threadId: string): Promise<Session> {
  return repos.sessions.start(learnerId, {
    threadId,
    projectId: null,
    contractId: null,
    mode: "learn",
    autonomy: null,
  });
}

// Appends a user-turn event and returns its id (used as a moment's turnId).
export async function recordEvent(
  repos: Repositories,
  learnerId: string,
  sessionId: string,
): Promise<string> {
  const id = newTestUlid();
  const record = await repos.events.append(learnerId, {
    id,
    sessionId,
    type: "turn.user",
    payload: { text: "hello" },
    causationId: null,
  });
  if (record === null) {
    throw new Error(`event ${id} already exists`);
  }
  return id;
}
