import type { ExperimentArm, Thread, ThreadMode, ThreadState } from "./contract-types";

export interface NewThread {
  readonly title: string;
  readonly mode: ThreadMode;
  readonly contractId: string | null;
  readonly experimentArm: ExperimentArm | null;
}

export interface ThreadRepository {
  create(learnerId: string, input: NewThread): Promise<Thread>;
  findById(learnerId: string, threadId: string): Promise<Thread | null>;
  // Excludes archived threads (archive keeps data; it only hides them from listings).
  listByLearner(learnerId: string): Promise<Thread[]>;
  // Fails for archived threads; use archive() to hide a thread.
  setState(learnerId: string, threadId: string, state: Exclude<ThreadState, "archived">): Promise<Thread>;
  archive(learnerId: string, threadId: string): Promise<Thread>;
}
