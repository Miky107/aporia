import type { Moment, UserParams } from "./contract-types";

export interface NewMoment {
  readonly threadId: string;
  readonly sessionId: string;
  readonly parentMomentId: string | null;
  readonly turnId: string;
  readonly title: string;
  readonly spec: Record<string, unknown>;
  readonly userParams: UserParams;
  readonly thumbRef: string | null;
  readonly pinnedName: string | null;
}

export interface MomentRepository {
  // Assigns the next fig_number inside the thread and advances threads.last_moment_id.
  append(learnerId: string, input: NewMoment): Promise<Moment>;
  findById(learnerId: string, momentId: string): Promise<Moment | null>;
  listByThread(learnerId: string, threadId: string): Promise<Moment[]>;
}
