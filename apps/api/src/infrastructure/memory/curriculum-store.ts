import { summarizeCoverage } from "@aporia/graph";
import type {
  CoverageReader,
  CurriculumStore,
  StoredCurriculumVersion,
} from "../../ports/curriculum.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { MemoryTables } from "./tables.js";

export interface MemoryCurriculumStore extends CurriculumStore {
  /** Drops every version of the owner (account erasure). */
  eraseOwner(ownerId: string): void;
  /** Drops the versions of one thread of the owner and returns how many there were (thread erasure). */
  eraseThread(ownerId: string, threadId: string): number;
}

/**
 * Process-local versions with the semantics of the db adapter: numbers are dense per thread, a stored input hash returns
 * the version already stored (created = false), and every call is scoped to one owner.
 */
export function createMemoryCurriculumStore(deps: {
  readonly clock: Clock;
  readonly ids: IdGenerator;
}): MemoryCurriculumStore {
  // owner -> thread -> versions in number order (version n sits at index n - 1)
  const byOwner = new Map<string, Map<string, StoredCurriculumVersion[]>>();

  const listOf = (ownerId: string, threadId: string): readonly StoredCurriculumVersion[] =>
    byOwner.get(ownerId)?.get(threadId) ?? [];

  const writable = (ownerId: string, threadId: string): StoredCurriculumVersion[] => {
    let threads = byOwner.get(ownerId);
    if (threads === undefined) {
      threads = new Map();
      byOwner.set(ownerId, threads);
    }
    let versions = threads.get(threadId);
    if (versions === undefined) {
      versions = [];
      threads.set(threadId, versions);
    }
    return versions;
  };

  return {
    insertVersion: (ownerId, input) => {
      const existing = listOf(ownerId, input.threadId).find(
        (version) => version.inputHash === input.inputHash,
      );
      if (existing !== undefined) return Promise.resolve({ version: existing, created: false });
      const versions = writable(ownerId, input.threadId);
      const stored: StoredCurriculumVersion = {
        id: deps.ids.next(),
        threadId: input.threadId,
        version: versions.length + 1,
        inputHash: input.inputHash,
        createdAt: deps.clock.now(),
        compiled: input.compiled,
      };
      versions.push(stored);
      return Promise.resolve({ version: stored, created: true });
    },
    latest: (ownerId, threadId) => Promise.resolve(listOf(ownerId, threadId).at(-1) ?? null),
    getVersion: (ownerId, threadId, version) =>
      Promise.resolve(listOf(ownerId, threadId).find((row) => row.version === version) ?? null),
    eraseOwner: (ownerId) => {
      byOwner.delete(ownerId);
    },
    eraseThread: (ownerId, threadId) => {
      const threads = byOwner.get(ownerId);
      const removed = threads?.get(threadId)?.length ?? 0;
      threads?.delete(threadId);
      return removed;
    },
  };
}

/** The marks the coverage projection wrote for the owner, summarised per concept and mark the way the db reads them. */
export function createMemoryCoverageReader(tables: MemoryTables): CoverageReader {
  return {
    listForThread: (ownerId, threadId) => {
      const marks = [...(tables.coverage.get(ownerId)?.values() ?? [])].filter(
        (mark) => mark.threadId === threadId,
      );
      return Promise.resolve(summarizeCoverage(marks));
    },
  };
}
