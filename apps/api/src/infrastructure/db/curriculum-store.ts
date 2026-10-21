import type { Repositories, ThreadCurriculumVersion } from "@aporia/db";
import type {
  CoverageReader,
  CurriculumStore,
  StoredCurriculumVersion,
} from "../../ports/curriculum.js";

function toStored(row: ThreadCurriculumVersion): StoredCurriculumVersion {
  return {
    id: row.id,
    threadId: row.threadId,
    version: row.version,
    inputHash: row.inputHash,
    createdAt: row.createdAt,
    compiled: row.compiled,
  };
}

/** Versions on PostgreSQL. The repository runs each call in its own RLS-scoped transaction and takes the lock that keeps numbers dense. */
export function createDbCurriculumStore(repos: Pick<Repositories, "curriculum">): CurriculumStore {
  const { curriculum } = repos;
  return {
    insertVersion: async (ownerId, input) => {
      const { version, created } = await curriculum.insertVersion(ownerId, input);
      return { version: toStored(version), created };
    },
    latest: async (ownerId, threadId) => {
      const row = await curriculum.latest(ownerId, threadId);
      return row === null ? null : toStored(row);
    },
    getVersion: async (ownerId, threadId, version) => {
      const row = await curriculum.getVersion(ownerId, threadId, version);
      return row === null ? null : toStored(row);
    },
  };
}

/** Coverage rows are reduced from the ledger that the event appender writes in the same transaction as each event. */
export function createDbCoverageReader(repos: Pick<Repositories, "coverage">): CoverageReader {
  const { coverage } = repos;
  return { listForThread: (ownerId, threadId) => coverage.listForThread(ownerId, threadId) };
}
