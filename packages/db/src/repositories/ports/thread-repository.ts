import type { ExperimentArm, Thread, ThreadMode, ThreadState } from "./contract-types";

export interface NewThread {
  readonly title: string;
  readonly mode: ThreadMode;
  readonly contractId: string | null;
  readonly experimentArm: ExperimentArm | null;
}

export interface ThreadSearch {
  readonly query: string;
  // Omitted: active, paused and closed threads. "archived" lists only archived threads.
  readonly state?: ThreadState | undefined;
  readonly limit: number;
}

export interface ThreadRepository {
  create(learnerId: string, input: NewThread): Promise<Thread>;
  findById(learnerId: string, threadId: string): Promise<Thread | null>;
  // Excludes archived threads (archive keeps data; it only hides them from listings). A given state lists only the
  // threads in that state, so "archived" lists the archived ones.
  listByLearner(
    learnerId: string,
    options?: { readonly state?: ThreadState | undefined },
  ): Promise<Thread[]>;
  // Fails for archived threads; use archive() to hide a thread.
  setState(
    learnerId: string,
    threadId: string,
    state: Exclude<ThreadState, "archived">,
  ): Promise<Thread>;
  // Fails for archived threads, like setState. Bumps updatedAt.
  rename(learnerId: string, threadId: string, title: string): Promise<Thread>;
  archive(learnerId: string, threadId: string): Promise<Thread>;
  // Restores an archived thread to active and bumps updatedAt. An active thread comes back unchanged. Fails for unknown threads.
  unarchive(learnerId: string, threadId: string): Promise<Thread>;
  // Discovery Engine position, stored as opaque JSON (the tutor owns its shape). Null before the first decided turn
  // or when the thread is not visible to the learner.
  readEngine(learnerId: string, threadId: string): Promise<unknown>;
  // Overwrites the engine position, and the mode when given, without touching updatedAt; a no-op for a thread the
  // learner cannot see.
  saveEngine(
    learnerId: string,
    threadId: string,
    engine: Record<string, unknown>,
    mode?: ThreadMode,
  ): Promise<void>;
  // BCP-47 tag (validated here). Fails for archived threads, like rename. Bumps updatedAt.
  setLang(learnerId: string, threadId: string, lang: string): Promise<Thread>;
  // Threads whose title, or whose summary text, matches the query (plainto_tsquery, 'simple' config). Ordered by
  // updatedAt desc. Thread summaries are joined with a left join, so threads without a summary still match on title.
  search(learnerId: string, input: ThreadSearch): Promise<Thread[]>;
}
