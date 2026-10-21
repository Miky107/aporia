import { EngineSnapshotSchema, type EngineSnapshot } from "@aporia/tutor";

/** Where the Discovery Engine position of a thread survives a restart. The tutor's projection is only a cache of it. */
export interface EngineStore {
  /** Undefined when nothing was saved or the stored value no longer parses (a changed state machine restarts the thread). */
  load(threadId: string): Promise<EngineSnapshot | undefined>;
  save(threadId: string, snapshot: EngineSnapshot): Promise<void>;
}

/** Validates a stored value; anything that is not a current snapshot reads as absent. */
export function parseEngine(value: unknown): EngineSnapshot | undefined {
  const parsed = EngineSnapshotSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function createMemoryEngineStore(): EngineStore {
  const snapshots = new Map<string, EngineSnapshot>();
  return {
    load: (threadId) => Promise.resolve(snapshots.get(threadId)),
    save: (threadId, snapshot) => {
      snapshots.set(threadId, snapshot);
      return Promise.resolve();
    },
  };
}
