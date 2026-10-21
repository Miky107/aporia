import { describe, expect, it } from "vitest";
import { DomainError } from "../domain/errors.js";
import {
  createSessionRepository,
  createThreadRepository,
} from "../infrastructure/memory/repositories.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { createThreadProfiles } from "../infrastructure/shared/thread-profiles.js";
import { createSessionService } from "./session-service.js";
import { createThreadService } from "./thread-service.js";

const OWNER = "learner-1";
const silent = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

function setup() {
  const clock = { now: () => new Date("2026-10-20T10:00:00Z") };
  let next = 0;
  const ids = { next: () => `id-${String(++next)}` };
  const deps = { tables: createMemoryTables(), clock, ids };
  const threads = createThreadService({
    threads: createThreadRepository(deps, createThreadProfiles()),
    logger: silent,
    clock,
  });
  const sessions = createSessionService(createSessionRepository(deps), threads);
  return { threads, sessions };
}

describe("session start on a thread", () => {
  it("opens a session on an active thread", async () => {
    const { threads, sessions } = setup();
    const thread = await threads.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    const session = await sessions.start(OWNER, thread.id);
    expect(session.threadId).toBe(thread.id);
  });

  it("refuses to open a session on an archived thread with a conflict", async () => {
    const { threads, sessions } = setup();
    const thread = await threads.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    await threads.archive(OWNER, thread.id);
    const attempt = sessions.start(OWNER, thread.id);
    await expect(attempt).rejects.toBeInstanceOf(DomainError);
    await expect(attempt).rejects.toMatchObject({
      kind: "conflict",
      message: "thread is archived",
    });
  });
});
