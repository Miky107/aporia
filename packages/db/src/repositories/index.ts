import type { AporiaDriverDb } from "../client";
import { type FieldCipher } from "../crypto/field-cipher";
import { createDrizzleAiInvocationRepository } from "./adapters/drizzle/ai-invocation-repository";
import { createDrizzleClosureRepository } from "./adapters/drizzle/closure-repository";
import { createDrizzleConsentRepository } from "./adapters/drizzle/consent-repository";
import { createDrizzleCoverageRepository } from "./adapters/drizzle/coverage-repository";
import { createDrizzleCurriculumRepository } from "./adapters/drizzle/curriculum-repository";
import { createDrizzleErasureRepository } from "./adapters/drizzle/erasure-repository";
import { createDrizzleEventRepository } from "./adapters/drizzle/event-repository";
import { createDrizzleExportRepository } from "./adapters/drizzle/export-repository";
import { createDrizzleGraphRepository } from "./adapters/drizzle/graph-repository";
import { createDrizzleMasteryRepository } from "./adapters/drizzle/mastery-repository";
import { createDrizzleMomentRepository } from "./adapters/drizzle/moment-repository";
import { createDrizzleNotebookRepository } from "./adapters/drizzle/notebook-repository";
import { createDrizzlePinRepository } from "./adapters/drizzle/pin-repository";
import { createDrizzleProjectionRepository } from "./adapters/drizzle/projection-repository";
import { createDrizzleReviewRepository } from "./adapters/drizzle/review-repository";
import { createDrizzleChallengeRepository } from "./adapters/drizzle/challenge-repository";
import { createDrizzleSlowLayerRepository } from "./adapters/drizzle/slow-layer-repository";
import { createDrizzleSessionRepository } from "./adapters/drizzle/session-repository";
import { createDrizzleThreadSummaryRepository } from "./adapters/drizzle/thread-summary-repository";
import { createDrizzleThreadRepository } from "./adapters/drizzle/thread-repository";
import type { Repositories } from "./ports/repositories";

export interface RepositoryOptions {
  // Seals events.payload, moments.spec, graph.nodes.body, notebook and review text. Required: there is no default, so a
  // deployment cannot store learner content in plaintext by omission. Plaintext needs the explicit noopCipher.
  readonly cipher: FieldCipher;
}

export function createRepositories(db: AporiaDriverDb, options: RepositoryOptions): Repositories {
  const { cipher } = options;
  return {
    threads: createDrizzleThreadRepository(db),
    sessions: createDrizzleSessionRepository(db),
    moments: createDrizzleMomentRepository(db, cipher),
    events: createDrizzleEventRepository(db, cipher),
    consents: createDrizzleConsentRepository(db),
    pins: createDrizzlePinRepository(db, cipher),
    notebook: createDrizzleNotebookRepository(db, cipher),
    graph: createDrizzleGraphRepository(db, cipher),
    mastery: createDrizzleMasteryRepository(db),
    invocations: createDrizzleAiInvocationRepository(db),
    projection: createDrizzleProjectionRepository(db, cipher),
    erasure: createDrizzleErasureRepository(db, cipher),
    closure: createDrizzleClosureRepository(db),
    curriculum: createDrizzleCurriculumRepository(db),
    coverage: createDrizzleCoverageRepository(db),
    exports: createDrizzleExportRepository(db),
    threadSummaries: createDrizzleThreadSummaryRepository(db),
    review: createDrizzleReviewRepository(db, cipher),
    challenges: createDrizzleChallengeRepository(db, cipher),
    slowLayers: createDrizzleSlowLayerRepository(db),
  };
}

export { EntityNotFoundError } from "./_shared/rows";
export * from "./ports/index";
export { createClosurePublisher } from "./adapters/drizzle/closure-publisher";
// Standalone (not in Repositories): the bucket table is not user-scoped and is used only by the API rate limiter.
export { createDrizzleRateLimitBucketRepository } from "./adapters/drizzle/rate-limit-bucket-repository";
// Standalone for the same reason: the consent policy port is the only consumer of the append-only event history.
export { createDrizzleConsentEventRepository } from "./adapters/drizzle/consent-event-repository";
// Standalone: cross-owner SECURITY DEFINER calls (migration 0011), used only by the scheduled retention job.
export { createDrizzleRetentionRepository } from "./adapters/drizzle/retention-repository";
export type {
  ClosurePublisher,
  PublishRequest,
  PublishResult,
  ScopeSpec,
} from "./adapters/drizzle/closure-publisher";
// Standalone (not in Repositories): one thread's derived rows (coverage, curriculum versions, concept links), for the erasure pipeline.
export { eraseThread, type ThreadErasureCounts } from "./adapters/drizzle/thread-erasure";
// Standalone: the auth rows need no cipher, so the auth store erases an account without building a repository set.
export { eraseAuthAccountRows } from "./adapters/drizzle/auth-erasure-rows";
