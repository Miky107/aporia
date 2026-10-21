import type { Moment, UserParams } from "./contract-types";
import type { Page, PageRequest } from "./pagination";

export interface NewMoment {
  readonly threadId: string;
  readonly sessionId: string;
  readonly parentMomentId: string | null;
  readonly turnId: string;
  readonly title: string;
  readonly spec: Record<string, unknown>;
  readonly userParams: UserParams;
  readonly thumbRef: string | null;
}

export interface MomentTitle {
  readonly id: string;
  readonly title: string;
}

export interface MomentRepository {
  // Assigns the next fig_number inside the thread and advances threads.last_moment_id.
  append(learnerId: string, input: NewMoment): Promise<Moment>;
  findById(learnerId: string, momentId: string): Promise<Moment | null>;
  // Titles of the given moments in one query. Ids the learner cannot see, or that do not exist, are left out.
  listTitles(learnerId: string, momentIds: readonly string[]): Promise<MomentTitle[]>;
  listByThread(learnerId: string, threadId: string): Promise<Moment[]>;
  // Newest first (created_at desc, id desc). Pass nextCursor back as cursor to read the next page.
  listPageByThread(
    learnerId: string,
    threadId: string,
    request: PageRequest,
  ): Promise<Page<Moment>>;
  // The first moment of listPageByThread, or null when the thread has none.
  latestByThread(learnerId: string, threadId: string): Promise<Moment | null>;
}
