import type { SessionEventDraft } from "@aporia/tutor";
import { describe, expect, it } from "vitest";
import type { Session } from "../../domain/session/session.js";
import { createMemoryCoverageReader } from "./curriculum-store.js";
import { createCoverageProjection } from "./coverage-projection.js";
import { createMemoryEventStore } from "./event-store.js";
import { createMemoryTables } from "./tables.js";

const OWNER = "owner-1";
const THREAD = "thread-1";
const SESSION = "session-1";
const NOW = new Date("2026-10-20T10:00:00.000Z");

function setup() {
  const tables = createMemoryTables();
  const session: Session = {
    id: SESSION,
    threadId: THREAD,
    ownerId: OWNER,
    createdAt: NOW,
    endedAt: null,
  };
  tables.sessions.set(SESSION, session);
  let next = 0;
  const events = createMemoryEventStore({
    clock: { now: () => NOW },
    ids: { next: () => `event-${String(++next)}` },
    onCoverage: createCoverageProjection(tables),
  });
  return { events, reader: createMemoryCoverageReader(tables) };
}

const marksOf = (rows: readonly { conceptKey: string; mark: string }[]) =>
  rows.map((row) => `${row.conceptKey}:${row.mark}`).sort();

describe("memory coverage ledger", () => {
  it("writes the marks of recorded events and reads them per thread", async () => {
    const { events, reader } = setup();
    await events.record({
      sessionId: SESSION,
      type: "moment.created",
      payload: { conceptKeys: ["derivada", "Bad Key"] },
    });
    await events.record({
      sessionId: SESSION,
      type: "evidence.recorded",
      payload: { conceptKeys: ["derivada"], outcome: "partial" },
    });
    expect(marksOf(await reader.listForThread(OWNER, THREAD))).toEqual([
      "derivada:practiced",
      "derivada:review",
      "derivada:seen",
    ]);
  });

  it("counts streamed events as the db does", async () => {
    const { events, reader } = setup();
    await events.append(SESSION, {
      event: "moment.created",
      data: { conceptKeys: ["limite"] },
    } as unknown as SessionEventDraft);
    expect(marksOf(await reader.listForThread(OWNER, THREAD))).toEqual(["limite:seen"]);
  });

  it("adds nothing when the same event is recorded again", async () => {
    const { events, reader } = setup();
    const input = {
      id: "same-event",
      sessionId: SESSION,
      type: "moment.created",
      payload: { conceptKeys: ["derivada"] },
    };
    await events.record(input);
    await events.record(input);
    expect(marksOf(await reader.listForThread(OWNER, THREAD))).toEqual(["derivada:seen"]);
  });

  it("keeps the marks of other threads and other owners out of the read", async () => {
    const { events, reader } = setup();
    await events.record({
      sessionId: SESSION,
      type: "moment.created",
      payload: { conceptKeys: ["derivada"] },
    });
    expect(await reader.listForThread(OWNER, "thread-2")).toEqual([]);
    expect(await reader.listForThread("owner-2", THREAD)).toEqual([]);
  });

  it("writes no marks for an event whose session is unknown", async () => {
    const { events, reader } = setup();
    await events.record({
      sessionId: "unknown",
      type: "moment.created",
      payload: { conceptKeys: ["derivada"] },
    });
    expect(await reader.listForThread(OWNER, THREAD)).toEqual([]);
  });
});
