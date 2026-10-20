import { createMemoryContextStore, EMPTY_THREAD, type ContextStore } from "@aporia/tutor";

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
 * carries the learner's goal and language; later turns update the projection incrementally (O(1) per event).
 */
export function createProfiledContextStore(profiles: ThreadProfiles): ContextStore {
  const inner = createMemoryContextStore();
  const seeded = new Set<string>();
  const ensureSeeded = (threadId: string): void => {
    if (seeded.has(threadId)) return;
    const profile = profiles.find(threadId);
    if (profile === undefined) return;
    seeded.add(threadId);
    inner.seed({ ...EMPTY_THREAD(threadId), lang: profile.lang, objective: profile.goal });
  };
  return {
    load: (threadId) => {
      ensureSeeded(threadId);
      return inner.load(threadId);
    },
    record: (threadId, event) => {
      ensureSeeded(threadId);
      return inner.record(threadId, event);
    },
  };
}
