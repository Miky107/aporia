import type {
  NotebookEntryRecord,
  Repositories,
  ThreadSummary as DbThreadSummary,
} from "@aporia/db";
import {
  EMPTY_PROJECTION,
  type NotebookEntry,
  type ProjectionState,
} from "../../domain/notebook/entry.js";
import type { NotebookStore, ThreadSummary } from "../../ports/notebook.js";
import type { IdGenerator } from "../../ports/runtime.js";

interface DbNotebookStoreDeps {
  readonly repos: Repositories;
  readonly ids: IdGenerator;
}

/**
 * Domain entry from a stored row. A row without a session (its session was erased) reads back as an empty
 * sessionId, the domain's "not known" value.
 */
export function toDomainEntry(record: NotebookEntryRecord): NotebookEntry {
  return {
    kind: record.kind,
    sourceEventId: record.sourceEventId,
    sessionId: record.sessionId ?? "",
    threadId: record.threadId,
    createdAt: record.createdAt,
    momentId: record.momentId,
    text: record.text,
    closedBy: record.resolvedByEventId,
  };
}

/** Stored row from a domain entry. The id is only used when the entry is new; a stored entry keeps its own id. */
export function toEntryRecord(entry: NotebookEntry, id: string): NotebookEntryRecord {
  if (entry.threadId === null) {
    throw new Error(
      `notebook entry ${entry.kind}/${entry.sourceEventId} has no thread and cannot be stored`,
    );
  }
  return {
    id,
    kind: entry.kind,
    sourceEventId: entry.sourceEventId,
    threadId: entry.threadId,
    sessionId: entry.sessionId === "" ? null : entry.sessionId,
    momentId: entry.momentId,
    text: entry.text,
    resolvedByEventId: entry.closedBy,
    createdAt: entry.createdAt,
  };
}

export function toApiSummary(summary: DbThreadSummary): ThreadSummary {
  return {
    text: summary.text,
    lang: summary.lang,
    updatedAt: summary.updatedAt,
    throughEventId: summary.lastEventId,
    eventIds: summary.sourceEventIds,
  };
}

/**
 * The notebook store on PostgreSQL. Utterance text needs no copy here: it is the payload of the user.utterance
 * event itself, so the remember step is a no-op and utterancesById reads the events table.
 */
export function createDbNotebookStore({ repos, ids }: DbNotebookStoreDeps): NotebookStore {
  return {
    loadProjection: async (ownerId): Promise<ProjectionState> => {
      const [records, cursor] = await Promise.all([
        repos.notebook.listEntries(ownerId),
        repos.notebook.getCursor(ownerId),
      ]);
      if (records.length === 0 && cursor === null) {
        return EMPTY_PROJECTION;
      }
      return { entries: records.map(toDomainEntry), cursor };
    },

    // Entries first, cursor last: if the cursor write is lost, replaying the batch upserts the same keys again.
    saveProjection: async (ownerId, state) => {
      await repos.notebook.upsertEntries(
        ownerId,
        state.entries.map((entry) => toEntryRecord(entry, ids.next())),
      );
      await repos.notebook.setCursor(ownerId, state.cursor);
    },

    rememberUtterances: () => Promise.resolve(),

    utterancesById: (ownerId, utteranceIds) => repos.notebook.utterancesById(ownerId, utteranceIds),

    loadSummary: async (ownerId, threadId) => {
      const summary = await repos.threadSummaries.getThreadSummary(ownerId, threadId);
      return summary === null ? null : toApiSummary(summary);
    },

    saveSummary: async (ownerId, threadId, summary) => {
      if (summary.throughEventId === null) {
        throw new Error("a thread summary must name the last event it read");
      }
      await repos.threadSummaries.upsertThreadSummary(ownerId, {
        threadId,
        text: summary.text,
        lang: summary.lang,
        sourceEventIds: [...summary.eventIds],
        lastEventId: summary.throughEventId,
      });
    },
  };
}
