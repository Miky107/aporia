import { createMemoryContextStore, EMPTY_THREAD, type ContextStore } from "@aporia/tutor";
import type { EngineStore } from "./engine-store.js";

/** What the tutor needs of a thread that storage may not keep (the db has a title, no goal and no language). */
export interface ThreadProfile {
  readonly goal: string;
  readonly lang: string;
  readonly mode: string;
}

/** Bounded-by-thread registry filled when a thread is created or first read after a restart. */
export interface ThreadProfiles {
  remember(threadId: string, profile: ThreadProfile): void;
  find(threadId: string): ThreadProfile | undefined;
}

export function createThreadProfiles(): ThreadProfiles {
  const profiles = new Map<string, ThreadProfile>();
  return {
    remember: (threadId, profile) => {
      profiles.set(threadId, profile);
    },
    find: (threadId) => profiles.get(threadId),
  };
}

/**
 * The tutor's bounded thread projection. First load of a thread is seeded from its profile so the prompt
 * carries the learner's goal and language, and from the engine store so the Discovery Engine resumes where it was
 * after a restart. Later turns update the projection incrementally (O(1) per event); a new engine position is
 * written through, and a failed write is reported without failing the turn (the next turn writes again).
 */
export function createProfiledContextStore(
  profiles: ThreadProfiles,
  engines?: EngineStore,
  onEngineError: (threadId: string, error: unknown) => void = () => undefined,
): ContextStore {
  const inner = createMemoryContextStore();
  const seeding = new Map<string, Promise<void>>();
  const seed = async (threadId: string): Promise<void> => {
    const profile = profiles.find(threadId);
    if (profile === undefined) return;
    const engine = await engines?.load(threadId).catch((error: unknown) => {
      onEngineError(threadId, error);
      return undefined;
    });
    inner.seed({ ...EMPTY_THREAD(threadId), lang: profile.lang, objective: profile.goal, engine });
  };
  const ensureSeeded = (threadId: string): Promise<void> => {
    const pending = seeding.get(threadId);
    if (pending !== undefined) return pending;
    if (profiles.find(threadId) === undefined) return Promise.resolve();
    const started = seed(threadId);
    seeding.set(threadId, started);
    return started;
  };
  return {
    load: async (threadId) => {
      await ensureSeeded(threadId);
      return inner.load(threadId);
    },
    record: async (threadId, event) => {
      await ensureSeeded(threadId);
      const next = await inner.record(threadId, event);
      if (event.kind === "turn" && event.engine !== undefined && engines !== undefined) {
        await engines.save(threadId, event.engine).catch((error: unknown) => {
          onEngineError(threadId, error);
        });
      }
      return next;
    },
  };
}
