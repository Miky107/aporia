import type { AiInvocationRepository } from "./ai-invocation-repository";
import type { ClosureRepository } from "./closure-repository";
import type { ConsentRepository } from "./consent-repository";
import type { CoverageRepository } from "./coverage-repository";
import type { CurriculumRepository } from "./curriculum-repository";
import type { ErasureRepository } from "./erasure-repository";
import type { EventRepository } from "./event-repository";
import type { ExportRepository } from "./export-repository";
import type { GraphRepository } from "./graph-repository";
import type { MasteryRepository } from "./mastery-repository";
import type { MomentRepository } from "./moment-repository";
import type { NotebookRepository } from "./notebook-repository";
import type { PinRepository } from "./pin-repository";
import type { ProjectionRepository } from "./projection-repository";
import type { SessionRepository } from "./session-repository";
import type { ReviewRepository } from "./review-repository";
import type { ThreadRepository } from "./thread-repository";
import type { ThreadSummaryRepository } from "./thread-summary-repository";

export interface Repositories {
  readonly threads: ThreadRepository;
  readonly sessions: SessionRepository;
  readonly moments: MomentRepository;
  readonly events: EventRepository;
  readonly consents: ConsentRepository;
  readonly pins: PinRepository;
  readonly notebook: NotebookRepository;
  readonly graph: GraphRepository;
  readonly mastery: MasteryRepository;
  readonly invocations: AiInvocationRepository;
  readonly projection: ProjectionRepository;
  readonly erasure: ErasureRepository;
  readonly closure: ClosureRepository;
  readonly curriculum: CurriculumRepository;
  readonly coverage: CoverageRepository;
  readonly exports: ExportRepository;
  readonly threadSummaries: ThreadSummaryRepository;
  readonly review: ReviewRepository;
}
