import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { AporiaDriverDb } from "../../../client";
import type { FieldCipher } from "../../../crypto/field-cipher";
import { openText, sealText } from "../../../crypto/sealed-text";
import { events } from "../../../schema/interaction/events";
import { notebookCursors } from "../../../schema/interaction/notebook_cursors";
import { NOTEBOOK_KINDS, notebookEntries } from "../../../schema/interaction/notebook_entries";
import {
  type Keyed,
  type KeysetPosition,
  assertPageLimit,
  keysetAfter,
  readCursor,
  takePage,
} from "../../_shared/keyset";
import { firstOrNull } from "../../_shared/rows";
import { type AporiaTx, withLearnerScope } from "../../_shared/scope";
import { assertUlid } from "../../_shared/ulid";
import type { Page, PageRequest } from "../../ports/pagination";
import type {
  NotebookEntryRecord,
  NotebookKind,
  NotebookRepository,
} from "../../ports/notebook-repository";
import { toEvent } from "./event-repository";

type NotebookRow = typeof notebookEntries.$inferSelect;

const USER_UTTERANCE = "user.utterance";
// Rows per INSERT. Each row binds about ten parameters, so this stays well under Postgres' 65535-parameter limit.
const UPSERT_CHUNK = 500;

function toKind(value: string): NotebookKind {
  if ((NOTEBOOK_KINDS as readonly string[]).includes(value)) {
    return value as NotebookKind;
  }
  throw new Error(`notebook entry has an unknown kind: ${value}`);
}

async function toEntry(row: NotebookRow, cipher: FieldCipher): Promise<NotebookEntryRecord> {
  return {
    id: row.id,
    kind: toKind(row.kind),
    sourceEventId: row.sourceEventId,
    threadId: row.threadId,
    sessionId: row.sessionId,
    momentId: row.momentId,
    text: await openText(cipher, row.learnerId, row.bodySealed),
    resolvedByEventId: row.resolvedByEventId,
    createdAt: row.createdAt,
  };
}

function assertDistinctIdentities(entries: readonly NotebookEntryRecord[]): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    assertUlid(entry.id);
    const key = `${entry.kind}\u0000${entry.sourceEventId}`;
    // A duplicate would make one INSERT ... ON CONFLICT touch the same row twice, which Postgres rejects.
    if (seen.has(key)) {
      throw new RangeError(
        `notebook entry ${entry.kind}/${entry.sourceEventId} appears twice in one batch`,
      );
    }
    seen.add(key);
  }
}

async function listEntries(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
): Promise<readonly NotebookEntryRecord[]> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(notebookEntries)
      .where(eq(notebookEntries.learnerId, learnerId))
      .orderBy(asc(notebookEntries.createdAt), asc(notebookEntries.id));
    return Promise.all(rows.map((row) => toEntry(row, cipher)));
  });
}

// Oldest first by (createdAt, id). The cursor carries created_at as Postgres text, so no microseconds are lost.
async function fetchEntryPage(
  tx: AporiaTx,
  learnerId: string,
  position: KeysetPosition | null,
  limit: number,
): Promise<Keyed<NotebookRow>[]> {
  const learnerFilter = eq(notebookEntries.learnerId, learnerId);
  const where =
    position === null
      ? learnerFilter
      : and(
          learnerFilter,
          keysetAfter(
            { at: notebookEntries.createdAt, id: notebookEntries.id, idKind: "ulid" },
            position,
            "asc",
          ),
        );
  return tx
    .select({ row: notebookEntries, at: sql<string>`${notebookEntries.createdAt}::text` })
    .from(notebookEntries)
    .where(where)
    .orderBy(asc(notebookEntries.createdAt), asc(notebookEntries.id))
    .limit(limit + 1);
}

async function listEntriesPage(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  request: PageRequest,
): Promise<Page<NotebookEntryRecord>> {
  const limit = assertPageLimit(request.limit);
  const position = readCursor(request.cursor, "ulid");
  return withLearnerScope(db, learnerId, async (tx) => {
    const { kept, nextCursor } = takePage(
      await fetchEntryPage(tx, learnerId, position, limit),
      limit,
    );
    const items = await Promise.all(kept.map((entry) => toEntry(entry.row, cipher)));
    return { items, nextCursor };
  });
}

async function upsertEntries(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  entries: readonly NotebookEntryRecord[],
): Promise<void> {
  if (entries.length === 0) {
    return;
  }
  assertDistinctIdentities(entries);
  const sealed = await Promise.all(
    entries.map(async (entry) => ({
      entry,
      bodySealed: await sealText(cipher, learnerId, entry.text),
    })),
  );
  await withLearnerScope(db, learnerId, async (tx) => {
    for (let start = 0; start < sealed.length; start += UPSERT_CHUNK) {
      const chunk = sealed.slice(start, start + UPSERT_CHUNK);
      await tx
        .insert(notebookEntries)
        .values(
          chunk.map(({ entry, bodySealed }) => ({
            id: entry.id,
            learnerId,
            threadId: entry.threadId,
            sessionId: entry.sessionId,
            kind: entry.kind,
            sourceEventId: entry.sourceEventId,
            momentId: entry.momentId,
            bodySealed,
            resolvedByEventId: entry.resolvedByEventId,
            createdAt: entry.createdAt,
          })),
        )
        // An existing entry keeps its id, text and createdAt. Retiring is one-way: once set, resolvedByEventId stays.
        .onConflictDoUpdate({
          target: [notebookEntries.kind, notebookEntries.sourceEventId],
          set: {
            resolvedByEventId: sql`coalesce(${notebookEntries.resolvedByEventId}, excluded.resolved_by_event_id)`,
          },
        });
    }
  });
}

async function getCursor(db: AporiaDriverDb, learnerId: string): Promise<string | null> {
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select({ lastEventId: notebookCursors.lastEventId })
      .from(notebookCursors)
      .where(eq(notebookCursors.learnerId, learnerId))
      .limit(1);
    const row = firstOrNull(rows);
    return row === null ? null : row.lastEventId;
  });
}

async function setCursor(
  db: AporiaDriverDb,
  learnerId: string,
  lastEventId: string | null,
): Promise<void> {
  if (lastEventId !== null) {
    assertUlid(lastEventId);
  }
  await withLearnerScope(db, learnerId, async (tx) => {
    await tx
      .insert(notebookCursors)
      .values({ learnerId, lastEventId })
      .onConflictDoUpdate({
        target: notebookCursors.learnerId,
        set: { lastEventId, updatedAt: sql`now()` },
      });
  });
}

async function utterancesById(
  db: AporiaDriverDb,
  cipher: FieldCipher,
  learnerId: string,
  ids: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  ids.forEach((id) => assertUlid(id));
  if (ids.length === 0) {
    return new Map<string, string>();
  }
  return withLearnerScope(db, learnerId, async (tx) => {
    const rows = await tx
      .select()
      .from(events)
      .where(
        and(
          eq(events.learnerId, learnerId),
          eq(events.type, USER_UTTERANCE),
          inArray(events.id, [...ids]),
        ),
      );
    const decoded = await Promise.all(rows.map((row) => toEvent(row, cipher)));
    const texts = new Map<string, string>();
    for (const record of decoded) {
      const text = record.payload["text"];
      if (typeof text === "string") {
        texts.set(record.id, text);
      }
    }
    return texts;
  });
}

export function createDrizzleNotebookRepository(
  db: AporiaDriverDb,
  cipher: FieldCipher,
): NotebookRepository {
  return {
    listEntries: (learnerId) => listEntries(db, cipher, learnerId),
    listEntriesPage: (learnerId, request) => listEntriesPage(db, cipher, learnerId, request),
    upsertEntries: (learnerId, entries) => upsertEntries(db, cipher, learnerId, entries),
    getCursor: (learnerId) => getCursor(db, learnerId),
    setCursor: (learnerId, lastEventId) => setCursor(db, learnerId, lastEventId),
    utterancesById: (learnerId, ids) => utterancesById(db, cipher, learnerId, ids),
  };
}
