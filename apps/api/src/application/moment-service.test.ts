import { describe, expect, it } from "vitest";
import { pageNewestFirst } from "../domain/cursor.js";
import { MOMENT_PIN_EVENT } from "../domain/events/catalog.js";
import type { MomentRef } from "../domain/moment/moment.js";
import { createReviewItem } from "../domain/review/review-item.js";
import type { MomentFigure, MomentPageReader } from "../ports/moment-pages.js";
import type { MomentReader } from "../ports/repositories.js";
import type { InternalEvent, SessionEventStore } from "../ports/session-events.js";
import { createMemoryPersistence } from "../infrastructure/memory/persistence.js";
import { createMomentService, type MomentServiceDeps } from "./moment-service.js";
import type { ReviewService } from "./review-service.js";
import { createSessionService } from "./session-service.js";
import { createThreadService } from "./thread-service.js";

const OWNER = "learner-1";
const NOW = new Date("2026-10-20T15:00:00Z");
const silent = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

interface ReviewCall {
  readonly ownerId: string;
  readonly threadId: string;
  readonly momentId: string;
}

function figureRef(id: string, threadId: string, sessionId: string): MomentRef {
  return {
    id,
    threadId,
    sessionId,
    turnId: `turn-${id}`,
    title: `Figure ${id}`,
    figNumber: 1,
    pinnedName: null,
  };
}

function fakeMomentReader(figures: ReadonlyMap<string, MomentRef>): MomentReader {
  return {
    findById: (_ownerId, momentId) => Promise.resolve(figures.get(momentId)),
    listByThread: () => Promise.resolve([...figures.values()]),
  };
}

function fakeMomentPages(stored: MomentFigure[]): MomentPageReader {
  return {
    listPage: (_ownerId, threadId, request) =>
      Promise.resolve(
        pageNewestFirst(
          stored.filter((page) => page.threadId === threadId),
          request,
        ),
      ),
    latest: (_ownerId, threadId) =>
      Promise.resolve(
        pageNewestFirst(
          stored.filter((page) => page.threadId === threadId),
          { limit: 1, cursor: null },
        ).items[0] ?? null,
      ),
  };
}

function fakeReview(reviewCalls: ReviewCall[]): ReviewService {
  return {
    next: () => Promise.resolve(null),
    answer: () => Promise.reject(new Error("not used in this test")),
    summary: () => Promise.reject(new Error("not used in this test")),
    createForPin: (ownerId, threadId, momentId) => {
      reviewCalls.push({ ownerId, threadId, momentId });
      return Promise.resolve(
        createReviewItem({
          id: `item-${momentId}`,
          ownerId,
          threadId,
          momentId,
          conceptLabel: "Limits",
          title: momentId,
          now: NOW,
        }),
      );
    },
  };
}

async function setup() {
  const clock = { now: () => NOW };
  let next = 0;
  const ids = { next: () => `id-${String(++next)}` };
  const persistence = createMemoryPersistence({ clock, ids, logger: silent });
  const threads = createThreadService({ threads: persistence.threads, logger: silent, clock });
  const sessions = createSessionService(persistence.sessions, threads);
  const thread = await threads.create({ ownerId: OWNER, goal: "Limits", lang: "en" });
  const session = await sessions.start(OWNER, thread.id);

  const figures = new Map<string, MomentRef>([
    ["moment-1", figureRef("moment-1", thread.id, session.id)],
    ["moment-elsewhere", figureRef("moment-elsewhere", thread.id, "session-other")],
  ]);
  const stored: MomentFigure[] = [];
  const recorded: InternalEvent[] = [];
  const events: SessionEventStore = {
    ...persistence.events,
    record: (event) => {
      recorded.push(event);
      return persistence.events.record(event);
    },
  };
  const reviewCalls: ReviewCall[] = [];

  const deps: MomentServiceDeps = {
    moments: fakeMomentReader(figures),
    pages: fakeMomentPages(stored),
    events,
    sessions,
    threads,
    review: fakeReview(reviewCalls),
    clock,
  };
  return { service: createMomentService(deps), thread, session, stored, recorded, reviewCalls };
}

/** The service passes the scene through untouched, so the figure carries a placeholder spec: the scene is not inspected here. */
const PLACEHOLDER_SPEC = { version: "1" } as unknown as MomentFigure["spec"];

function momentPage(id: string, threadId: string, minutes: number): MomentFigure {
  return {
    id,
    threadId,
    sessionId: "session-1",
    turnId: `turn-${id}`,
    title: `Figure ${id}`,
    figNumber: minutes,
    pinnedName: null,
    createdAt: new Date(NOW.getTime() + minutes * 60_000),
    spec: PLACEHOLDER_SPEC,
    userParams: { n: minutes },
  };
}

describe("moment list", () => {
  it("walks the thread's moments newest first, one keyset page at a time", async () => {
    const { service, thread, stored } = await setup();
    stored.push(
      momentPage("moment-1", thread.id, 1),
      momentPage("moment-3", thread.id, 3),
      momentPage("moment-2", thread.id, 2),
    );
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await service.list(OWNER, thread.id, { limit: 1, cursor });
      seen.push(...page.items.map((item) => item.id));
      cursor = page.nextCursor;
    } while (cursor !== null);
    expect(seen).toEqual(["moment-3", "moment-2", "moment-1"]);
  });

  it("returns the thread's newest moment as latest on every page", async () => {
    const { service, thread, stored } = await setup();
    stored.push(momentPage("moment-1", thread.id, 1), momentPage("moment-2", thread.id, 2));
    const page = await service.list(OWNER, thread.id, { limit: 1 });
    expect(page.latest?.id).toBe("moment-2");
    expect(page.latest?.userParams).toEqual({ n: 2 });
    expect(page.items.map((item) => item.id)).toEqual(["moment-2"]);
  });

  it("returns a null latest for a thread without moments", async () => {
    const { service, thread } = await setup();
    const page = await service.list(OWNER, thread.id);
    expect(page).toEqual({ items: [], nextCursor: null, latest: null });
  });

  it("rejects a limit outside 1 to 200 as invalid", async () => {
    const { service, thread } = await setup();
    await expect(service.list(OWNER, thread.id, { limit: 0 })).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(service.list(OWNER, thread.id, { limit: 201 })).rejects.toMatchObject({
      kind: "invalid",
    });
  });

  it("refuses a thread the owner does not have as not_found", async () => {
    const { service } = await setup();
    await expect(service.list(OWNER, "thread-missing")).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("moment pin", () => {
  it("records the pin and creates the figure's review item in the moment's thread", async () => {
    const { service, session, thread, recorded, reviewCalls } = await setup();
    await service.pin(OWNER, session.id, "moment-1", "Graph");
    expect(recorded.map((event) => event.type)).toContain(MOMENT_PIN_EVENT);
    expect(reviewCalls).toEqual([{ ownerId: OWNER, threadId: thread.id, momentId: "moment-1" }]);
  });

  it("refuses a moment that belongs to another session as not_found, and creates nothing", async () => {
    const { service, session, recorded, reviewCalls } = await setup();
    await expect(
      service.pin(OWNER, session.id, "moment-elsewhere", undefined),
    ).rejects.toMatchObject({ kind: "not_found" });
    expect(recorded).toEqual([]);
    expect(reviewCalls).toEqual([]);
  });
});
