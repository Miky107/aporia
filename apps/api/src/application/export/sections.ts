import type { SessionEvent } from "@aporia/core/generated";
import type { Session } from "../../domain/session/session.js";
import type { Thread } from "../../domain/thread/thread.js";
import type { AuthStore } from "../../ports/auth-store.js";
import type { Persistence, TutorStores } from "../../ports/persistence.js";
import type {
  ExportSection,
  RecordSection,
  SectionContext,
  SectionCoverage,
} from "../../ports/export.js";

/** What the default sections read. The composition root passes the real ports; tests pass memory ones. */
export interface ExportSources extends Pick<
  Persistence,
  "threads" | "sessions" | "moments" | "events" | "consents"
> {
  readonly tutor: Pick<TutorStores, "moments">;
  readonly accounts: Pick<AuthStore, "findAccountById">;
}

const EVENT_PAGE = 500;

const ACCOUNT_NOTE =
  "Profile fields only. Passwords, password hashes, sessions, personal tokens and provider credentials are never exported.";
const ARCHIVED_NOTE =
  "Active threads only. Archived threads have no owner-wide reader yet and are not included.";
const EVENTS_NOTE =
  "Streamed session events only. Internal events (utterances, focus, pins, assessments) and archived threads are not included.";
const CONSENTS_NOTE = "Latest answer per purpose. Earlier answers are not included.";
const NOT_STORED_NOTE =
  "No owner-wide reader exists yet. This section is empty and does not prove that no such data exists.";

/** The sections every export carries, in archive order. Extra sections are registered next to these. */
export function createDefaultSections(sources: ExportSources): ExportSection[] {
  return [
    record("account", "complete", ACCOUNT_NOTE, (ctx) => accountRecords(sources.accounts, ctx)),
    record("threads", "partial", ARCHIVED_NOTE, (ctx) => threadRecords(sources, ctx)),
    record("sessions", "partial", ARCHIVED_NOTE, (ctx) => sessionRecords(sources, ctx)),
    record("events", "partial", EVENTS_NOTE, (ctx) => eventRecords(sources, ctx)),
    record("moments", "partial", ARCHIVED_NOTE, (ctx) => momentRecords(sources, ctx)),
    record("learner-model", "not-included", NOT_STORED_NOTE, noRecords),
    record("graph", "not-included", NOT_STORED_NOTE, noRecords),
    record("consents", "partial", CONSENTS_NOTE, (ctx) =>
      yieldAll(sources.consents.latest(ctx.ownerId), ctx.signal),
    ),
  ];
}

function record(
  name: string,
  coverage: SectionCoverage,
  notes: string,
  records: (ctx: SectionContext) => AsyncIterable<unknown>,
): RecordSection {
  return { kind: "records", name, coverage, notes, records };
}

async function* accountRecords(
  accounts: ExportSources["accounts"],
  ctx: SectionContext,
): AsyncGenerator {
  const account = await accounts.findAccountById(ctx.ownerId);
  if (account === undefined) return;
  yield {
    id: account.id,
    email: account.email,
    emailVerified: account.emailVerified,
    displayName: account.displayName,
    tenantId: account.tenantId,
    createdAt: account.createdAt,
  };
}

async function* threadRecords(
  sources: Pick<ExportSources, "threads">,
  ctx: SectionContext,
): AsyncGenerator<Thread> {
  yield* yieldAll(sources.threads.listByOwner(ctx.ownerId), ctx.signal);
}

async function* sessionsOf(sources: ExportSources, ctx: SectionContext): AsyncGenerator<Session> {
  for await (const thread of threadRecords(sources, ctx)) {
    yield* yieldAll(sources.sessions.listByThread(ctx.ownerId, thread.id), ctx.signal);
  }
}

async function* sessionRecords(
  sources: ExportSources,
  ctx: SectionContext,
): AsyncGenerator<Session> {
  yield* sessionsOf(sources, ctx);
}

async function* eventRecords(
  sources: ExportSources,
  ctx: SectionContext,
): AsyncGenerator<SessionEvent> {
  for await (const session of sessionsOf(sources, ctx)) {
    yield* eventsOf(sources.events, session.id, ctx.signal);
  }
}

/** Pages one session's streamed events by seq (keyset, no offset). */
async function* eventsOf(
  events: ExportSources["events"],
  sessionId: string,
  signal: AbortSignal,
): AsyncGenerator<SessionEvent> {
  let after = 0;
  for (;;) {
    const page = await events.after(sessionId, after, EVENT_PAGE);
    for (const event of page) {
      signal.throwIfAborted();
      yield event;
    }
    const last = page.at(-1);
    if (last === undefined || page.length < EVENT_PAGE) return;
    after = last.data.seq;
  }
}

async function* momentRecords(sources: ExportSources, ctx: SectionContext): AsyncGenerator {
  for await (const thread of threadRecords(sources, ctx)) {
    for (const ref of await sources.moments.listByThread(ctx.ownerId, thread.id)) {
      ctx.signal.throwIfAborted();
      const moment = await sources.tutor.moments.get(ref.id);
      if (moment !== undefined) yield moment;
    }
  }
}

/** A section with no owner-wide reader. The stream is empty, which never proves that no such data exists. */
function noRecords(): AsyncIterable<unknown> {
  return {
    [Symbol.asyncIterator]: () => ({
      next: () => Promise.resolve({ done: true as const, value: undefined }),
    }),
  };
}

async function* yieldAll<T>(items: Promise<readonly T[]>, signal: AbortSignal): AsyncGenerator<T> {
  for (const item of await items) {
    signal.throwIfAborted();
    yield item;
  }
}
