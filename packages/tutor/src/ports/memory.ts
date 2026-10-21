import type { Moment, PlannerExcerpt, SessionEvent } from "@aporia/core/generated";
import type {
  EventLog,
  FallbackTexts,
  GraphReader,
  Job,
  MomentStore,
  Scheduler,
  SessionEventDraft,
} from "../domain/types.js";
import { crisisText, redirectText } from "../safety/crisis-text.js";

export interface MemoryEventLog extends EventLog {
  readonly events: readonly SessionEvent[];
  forSession(sessionId: string): readonly SessionEvent[];
}

/** Assigns `seq` per session. `now` is injected so replays are deterministic. */
export function createMemoryEventLog(now: () => number = Date.now): MemoryEventLog {
  const all: SessionEvent[] = [];
  const seqs = new Map<string, number>();
  const bySession = new Map<string, SessionEvent[]>();
  return {
    get events() {
      return all;
    },
    forSession: (id) => bySession.get(id) ?? [],
    append: (sessionId, draft: SessionEventDraft) => {
      const seq = seqs.get(sessionId) ?? 0;
      seqs.set(sessionId, seq + 1);
      const data = { ...draft.data, schemaVersion: "1", seq, ts: new Date(now()).toISOString() };
      const event = { event: draft.event, data } as SessionEvent;
      all.push(event);
      bySession.set(sessionId, [...(bySession.get(sessionId) ?? []), event]);
      return Promise.resolve(event);
    },
  };
}

export interface MemoryMomentStore extends MomentStore {
  readonly all: readonly Moment[];
}

export function createMemoryMomentStore(): MemoryMomentStore {
  const moments = new Map<string, Moment>();
  return {
    get all() {
      return [...moments.values()];
    },
    get: (id) => Promise.resolve(moments.get(id)),
    put: (m) => {
      moments.set(m.id, m);
      return Promise.resolve();
    },
    nextFigNumber: (threadId) => {
      const figs = [...moments.values()]
        .filter((m) => m.threadId === threadId)
        .map((m) => m.figNumber ?? 0);
      return Promise.resolve(Math.max(0, ...figs) + 1);
    },
  };
}

export const EMPTY_EXCERPT: PlannerExcerpt = {
  due: [],
  frontier: [],
  openMisconceptions: [],
  prereqChain: [],
  recentEvidence: [],
  recentMoments: [],
  stuck: null,
};

export function createMemoryGraphReader(excerpt: PlannerExcerpt = EMPTY_EXCERPT): GraphReader {
  return { excerpt: () => Promise.resolve(excerpt) };
}

export interface MemoryScheduler extends Scheduler {
  readonly completed: readonly string[];
  readonly failed: readonly string[];
}

/** Bounded-concurrency queue: jobs never block the turn and never throw into it. */
export function createMemoryScheduler(concurrency = 2): MemoryScheduler {
  const queue: Job[] = [];
  const completed: string[] = [];
  const failed: string[] = [];
  const controller = new AbortController();
  let running = 0;
  let waiters: (() => void)[] = [];
  const settle = (): void => {
    if (running === 0 && queue.length === 0) {
      const done = waiters;
      waiters = [];
      done.forEach((w) => {
        w();
      });
    }
  };
  const pump = (): void => {
    while (running < concurrency && queue.length > 0) {
      const job = queue.shift();
      if (!job) break;
      running += 1;
      void job
        .run(controller.signal)
        .then(() => completed.push(job.name))
        .catch(() => failed.push(job.name))
        .finally(() => {
          running -= 1;
          pump();
          settle();
        });
    }
  };
  return {
    completed,
    failed,
    submit: (job) => {
      queue.push(job);
      pump();
    },
    idle: () =>
      running === 0 && queue.length === 0
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            waiters.push(resolve);
          }),
  };
}

/** The safety texts only: crisis and redirect, fixed and reviewed. Nothing else is written by the engine. */
export function createDefaultFallbackTexts(): FallbackTexts {
  return {
    crisis: (lang, region) => crisisText(lang, region),
    redirect: (lang) => redirectText(lang),
  };
}
