import {
  createMemoryContextStore,
  EMPTY_THREAD,
  type ContextEvent,
  type ContextStore,
  type EngineSnapshot,
  type ThreadState,
} from "@aporia/tutor";
import type { ThreadMode, ThreadModeSource } from "../../domain/thread/thread.js";
import type { EngineStore } from "./engine-store.js";

/** What the tutor needs of a thread that storage may not keep (the db has a title, no goal and no language). */
export interface ThreadProfile {
  readonly goal: string;
  readonly lang: string;
  /** The live stance: the tutor's reading or the person's choice, kept here so thread reads show it without a db trip. */
  readonly mode: ThreadMode;
  readonly modeSource: ThreadModeSource;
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

/** The stance the tutor's projection now holds reaches the profile, so thread reads show what the tutor works in. */
function followStance(profiles: ThreadProfiles, threadId: string, state: ThreadState): void {
  const stance = state.engine?.stance;
  const profile = profiles.find(threadId);
  if (stance === undefined || profile === undefined) return;
  if (stance.mode === profile.mode && stance.source === profile.modeSource) return;
  profiles.remember(threadId, { ...profile, mode: stance.mode, modeSource: stance.source });
}

/** A turn that moved the engine, and a stance the person chose, are written through to the engine store. */
const engineOf = (event: ContextEvent, state: ThreadState): EngineSnapshot | undefined =>
  event.kind === "stance" ? state.engine : event.kind === "turn" ? event.engine : undefined;

/**
 * The tutor's bounded thread projection. First load of a thread is seeded from its profile so the prompt
 * carries the learner's goal and language, and from the engine store so the Discovery Engine and the stance resume
 * where they were after a restart. Later turns update the projection incrementally (O(1) per event); a new engine
 * position is written through, and a failed write is reported without failing the turn (the next turn writes again).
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
    const mode = engine?.stance?.mode ?? profile.mode;
    inner.seed({
      ...EMPTY_THREAD(threadId),
      mode,
      lang: profile.lang,
      objective: profile.goal,
      engine,
    });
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
      followStance(profiles, threadId, next);
      const engine = engineOf(event, next);
      if (engine !== undefined && engines !== undefined) {
        await engines.save(threadId, engine).catch((error: unknown) => {
          onEngineError(threadId, error);
        });
      }
      return next;
    },
  };
}
