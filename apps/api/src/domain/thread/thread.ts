import { truncate } from "../text.js";

export const THREAD_MODES = ["learn", "practice", "studio", "research", "debug"] as const;
export const THREAD_STATES = ["active", "paused", "closed", "archived"] as const;
export type ThreadMode = (typeof THREAD_MODES)[number];
export type ThreadState = (typeof THREAD_STATES)[number];
/** Who set the mode: pending until the tutor's first confident reading, then inferred, or person once they chose. */
export type ThreadModeSource = "pending" | "inferred" | "person";

/** The placeholder a new thread holds until the tutor reads its stance from the goal and the first turn (ADR-035). */
export const DEFAULT_THREAD_MODE: ThreadMode = "learn";
/** Used when a thread is created or read without a language. English is the primary product language. */
export const DEFAULT_LANG = "en";
export const THREAD_TITLE_MAX = 80;

export interface Thread {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly goal: string;
  /** BCP-47 of the thread. Null until the first utterance sets it (see withLang). */
  readonly lang: string | null;
  /** The stance the tutor works in: a hint the goal and each message can override, never a cage (ADR-035). */
  readonly mode: ThreadMode;
  readonly modeSource: ThreadModeSource;
  readonly state: ThreadState;
  readonly lastMomentId: string | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface NewThreadInput {
  readonly id: string;
  readonly ownerId: string;
  readonly goal: string;
  readonly lang: string | null;
  readonly now: Date;
}

/** A new thread's mode is pending: the tutor infers it from the goal and the first turn. */
export function createThread(input: NewThreadInput): Thread {
  const goal = input.goal.trim();
  return {
    id: input.id,
    ownerId: input.ownerId,
    title: truncate(goal, THREAD_TITLE_MAX),
    goal,
    lang: input.lang,
    mode: DEFAULT_THREAD_MODE,
    modeSource: "pending",
    state: "active",
    lastMomentId: null,
    createdAt: input.now,
    updatedAt: input.now,
  };
}

export function renamed(thread: Thread, title: string, now: Date): Thread {
  return { ...thread, title, updatedAt: now };
}

/** Sets the language once, from the first utterance. A thread that already has a language keeps it. */
export function withLang(thread: Thread, lang: string): Thread {
  return thread.lang === null ? { ...thread, lang } : thread;
}

export function withLastMoment(thread: Thread, momentId: string, now: Date): Thread {
  return { ...thread, lastMomentId: momentId, updatedAt: now };
}

export function filterByState(
  threads: readonly Thread[],
  state: ThreadState | undefined,
): readonly Thread[] {
  return state === undefined ? threads : threads.filter((thread) => thread.state === state);
}

export function sortByRecentActivity(threads: readonly Thread[]): readonly Thread[] {
  return [...threads].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}
