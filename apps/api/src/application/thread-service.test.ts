import { describe, expect, it } from "vitest";
import { DomainError } from "../domain/errors.js";
import type { LogFields, Logger } from "../ports/observability.js";
import { createMemoryNotebookStore } from "../infrastructure/memory/notebook-store.js";
import { createThreadRepository } from "../infrastructure/memory/repositories.js";
import { createMemoryTables } from "../infrastructure/memory/tables.js";
import { createThreadProfiles } from "../infrastructure/shared/thread-profiles.js";
import { createThreadService } from "./thread-service.js";

const OWNER = "learner-1";

function recordingLogger(): { logger: Logger; events: string[] } {
  const events: string[] = [];
  const record = (_fields: LogFields, message: string): void => {
    events.push(message);
  };
  return { events, logger: { debug: record, info: record, warn: record, error: record } };
}

function setup() {
  const clock = { now: () => new Date("2026-10-20T10:00:00Z") };
  let next = 0;
  const ids = { next: () => `thread-${String(++next)}` };
  const tables = createMemoryTables();
  const repository = createThreadRepository({ tables, clock, ids }, createThreadProfiles());
  const { logger, events } = recordingLogger();
  const summaries = createMemoryNotebookStore(tables);
  return {
    events,
    summaries,
    service: createThreadService({ threads: repository, logger, clock }),
  };
}

describe("thread service lifecycle", () => {
  it("logs thread.created once per thread", async () => {
    const { service, events } = setup();
    await service.create({ ownerId: OWNER, goal: "  Entender derivadas  ", lang: undefined });
    expect(events).toEqual(["thread.created"]);
  });

  it("logs thread.archived once and keeps archive idempotent", async () => {
    const { service, events } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    const archived = await service.archive(OWNER, thread.id);
    expect(archived.state).toBe("archived");
    expect((await service.archive(OWNER, thread.id)).state).toBe("archived");
    expect(events).toEqual(["thread.created", "thread.archived"]);
  });

  it("restores an archived thread once, logs thread.unarchived and leaves an active thread unchanged", async () => {
    const { service, events } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    await service.archive(OWNER, thread.id);
    const restored = await service.unarchive(OWNER, thread.id);
    expect(restored).toMatchObject({ id: thread.id, state: "active", title: "Limits", lang: "en" });
    expect(await service.unarchive(OWNER, thread.id)).toMatchObject({ state: "active" });
    expect(events).toEqual(["thread.created", "thread.archived", "thread.unarchived"]);
  });

  it("answers not_found to another learner's unarchive and keeps the thread archived", async () => {
    const { service } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    await service.archive(OWNER, thread.id);
    const attempt = service.unarchive("learner-2", thread.id);
    await expect(attempt).rejects.toMatchObject({ kind: "not_found" });
    expect((await service.require(OWNER, thread.id)).state).toBe("archived");
  });

  it("refuses to rename an archived thread with a conflict", async () => {
    const { service } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    await service.archive(OWNER, thread.id);
    const attempt = service.rename(OWNER, thread.id, "Too late");
    await expect(attempt).rejects.toBeInstanceOf(DomainError);
    await expect(attempt).rejects.toMatchObject({ kind: "conflict" });
  });
});

describe("thread language and edits", () => {
  it("adopts the first learner language and keeps it afterwards", async () => {
    const { service } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: undefined });
    expect(thread.lang).toBeNull();
    expect((await service.adoptLang(OWNER, thread.id, "es")).lang).toBe("es");
    expect((await service.adoptLang(OWNER, thread.id, "en")).lang).toBe("es");
  });

  it("changes the title and the language in one update", async () => {
    const { service } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    const updated = await service.updateThread(OWNER, thread.id, {
      title: "Epsilon and delta",
      lang: "es",
    });
    expect(updated).toMatchObject({ title: "Epsilon and delta", lang: "es" });
  });

  it("refuses an update to an archived thread with a conflict", async () => {
    const { service } = setup();
    const thread = await service.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
    await service.archive(OWNER, thread.id);
    await expect(service.updateThread(OWNER, thread.id, { lang: "es" })).rejects.toMatchObject({
      kind: "conflict",
    });
  });
});

describe("thread search", () => {
  it("matches the title and the rolling summary, ignoring case", async () => {
    const { service, summaries } = setup();
    const byTitle = await service.create({ ownerId: OWNER, goal: "Epsilon and DELTA", lang: "en" });
    const bySummary = await service.create({ ownerId: OWNER, goal: "Sequences", lang: "en" });
    await service.create({ ownerId: OWNER, goal: "Integrals", lang: "en" });
    await summaries.saveSummary(OWNER, bySummary.id, {
      text: "The learner saw a sequence converge.",
      lang: "en",
      updatedAt: new Date("2026-10-20T10:00:00Z"),
      throughEventId: null,
      eventIds: [],
    });
    expect((await service.search(OWNER, { query: "delta" })).map((thread) => thread.id)).toEqual([
      byTitle.id,
    ]);
    expect((await service.search(OWNER, { query: "CONVERGE" })).map((thread) => thread.id)).toEqual(
      [bySummary.id],
    );
    expect(await service.search(OWNER, { query: "nothing like this" })).toEqual([]);
  });

  it("rejects a limit outside 1 to 200 as invalid", async () => {
    const { service } = setup();
    await expect(service.search(OWNER, { query: "x", limit: 0 })).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(service.search(OWNER, { query: "x", limit: 201 })).rejects.toMatchObject({
      kind: "invalid",
    });
  });
});
