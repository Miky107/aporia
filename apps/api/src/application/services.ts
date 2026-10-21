import type { Persistence } from "../ports/persistence.js";
import type { CredentialVault } from "../ports/credential-vault.js";
import type { Logger, Tracer } from "../ports/observability.js";
import type { Clock } from "../ports/runtime.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import type { JobQueue } from "../ports/jobs.js";
import type { MaterialsService } from "../ports/materials.js";
import type { NotebookModel } from "../ports/notebook-model.js";
import type { EmbeddingModel } from "../ports/embedding.js";
import { createConceptLinkService, type ConceptLinkService } from "./concept-links.js";
import {
  createConceptSuggestionService,
  type ConceptSuggestionService,
} from "./concept-suggestions.js";
import { createConsentService, type ConsentService } from "./consent/consent-service.js";
import type { ErasureService } from "./erasure/erasure-service.js";
import type { ExportService } from "./export/export-service.js";
import {
  createCurriculumService,
  type CurriculumService,
} from "./curriculum/curriculum-service.js";
import { createMomentService, type MomentService } from "./moment-service.js";
import { enqueueSummary } from "./notebook-jobs.js";
import { createNotebookService, type NotebookService } from "./notebook-service.js";
import { createReviewService, type ReviewService } from "./review-service.js";
import { createSessionService, type SessionService } from "./session-service.js";
import { createSettingsService, type SettingsService } from "./settings-service.js";
import { createSpeechService, type SpeechLimits, type SpeechService } from "./speech-service.js";
import { createThreadService, type ThreadService } from "./thread-service.js";
import type { SpeechPort } from "../ports/speech.js";
import { createTurnRunner, type TurnRunner } from "./turn-runner.js";
import { createTurnService, type TurnService } from "./turn-service.js";
import type { Tutor } from "@aporia/tutor";
import type { SessionPublisher } from "../ports/session-stream.js";

export interface AppServices {
  readonly threads: ThreadService;
  readonly sessions: SessionService;
  readonly turns: TurnService;
  readonly moments: MomentService;
  readonly notebook: NotebookService;
  readonly review: ReviewService;
  readonly erasure: ErasureService;
  readonly consents: ConsentService;
  readonly settings: SettingsService;
  readonly speech: SpeechService;
  readonly jobs: JobQueue;
  readonly runner: TurnRunner;
  readonly exports: ExportService;
  readonly curriculum: CurriculumService;
  /** Study materials (ADR-042): upload, URL and git intake, list, get, delete and hybrid search. */
  readonly materials: MaterialsService;
  /** Concept links of the learner: list, confirm, reject and concept search (ADR-036). */
  readonly conceptLinks: ConceptLinkService;
  /** Suggests links for a concept mention and records them as `link.suggested` events (ADR-036). */
  readonly conceptSuggestions: ConceptSuggestionService;
  /** The app clock. Routes read "now" from here so review due checks and replies share one time source. */
  readonly clock: Clock;
}

export interface ServicesDeps {
  readonly persistence: Persistence;
  readonly tutor: Tutor;
  readonly publisher: SessionPublisher;
  readonly vault: CredentialVault;
  readonly urls: UrlPolicy;
  readonly speech: SpeechPort;
  readonly speechLimits: SpeechLimits;
  readonly clock: Clock;
  readonly logger: Logger;
  readonly tracer: Tracer;
  readonly jobs: JobQueue;
  readonly exports: ExportService;
  readonly erasure: ErasureService;
  /** The model behind summaries, retention questions and answer replies. Required: composition must pass it. */
  readonly notebookModel: NotebookModel;
  /** Study materials service, composed with the ingest job and the blob store. */
  readonly materials: MaterialsService;
  /** The embedding model behind concept suggestions. Null when no embedding backend is configured: nothing is suggested. */
  readonly conceptEmbedder: EmbeddingModel | null;
}

/** Ends a session, then queues its thread summary. A failed enqueue is logged: the session has already ended. */
function sessionsWithSummaries(deps: ServicesDeps, threads: ThreadService): SessionService {
  return createSessionService(deps.persistence.sessions, threads, (ended) =>
    enqueueSummary(deps.jobs, ended.ownerId, ended.threadId).catch((error: unknown) => {
      deps.logger.error(
        { sessionId: ended.id, error: String(error) },
        "notebook.summary.enqueue_failed",
      );
    }),
  );
}

function reviewOf(deps: ServicesDeps): ReviewService {
  const { persistence } = deps;
  return createReviewService({
    reviews: persistence.reviews,
    threads: persistence.threads,
    moments: persistence.moments,
    concepts: persistence.concepts,
    model: deps.notebookModel,
    jobs: deps.jobs,
    ids: persistence.reviewIds,
    clock: deps.clock,
  });
}

type CoreServices = Pick<AppServices, "threads" | "sessions" | "review" | "runner">;

/** The services that run on a session: turns, moments and the notebook. */
function sessionBoundServices(
  deps: ServicesDeps,
  core: CoreServices,
): Pick<AppServices, "turns" | "moments" | "notebook"> {
  const { persistence, clock } = deps;
  const { threads, sessions, review, runner } = core;
  return {
    turns: createTurnService({
      turns: persistence.turns,
      moments: persistence.moments,
      events: persistence.events,
      turnIds: persistence.turnIds,
      clock,
      sessions,
      runner,
      tracer: deps.tracer,
      threads,
    }),
    moments: createMomentService({
      moments: persistence.moments,
      pages: persistence.momentPages,
      events: persistence.events,
      sessions,
      threads,
      review,
      clock,
    }),
    notebook: createNotebookService({
      threads,
      store: persistence.notebook,
      events: persistence.learnerEvents,
      moments: persistence.moments,
      reviews: persistence.reviews,
      clock,
    }),
  };
}

/** Wires application services. Pure composition; no I/O happens here. */
export function createServices(deps: ServicesDeps): AppServices {
  const { persistence, clock, logger } = deps;
  const threads = createThreadService({ threads: persistence.threads, logger, clock });
  const sessions = sessionsWithSummaries(deps, threads);
  const review = reviewOf(deps);
  const runner = createTurnRunner({ tutor: deps.tutor, publisher: deps.publisher, logger });
  const core = { threads, sessions, review, runner };
  return {
    ...core,
    ...sessionBoundServices(deps, core),
    consents: createConsentService(persistence.consents),
    settings: createSettingsService(deps.vault, deps.urls),
    speech: createSpeechService({ speech: deps.speech, limits: deps.speechLimits, logger }),
    jobs: deps.jobs,
    exports: deps.exports,
    erasure: deps.erasure,
    curriculum: createCurriculumService({
      threads,
      store: persistence.curriculum,
      coverage: persistence.coverage,
      materials: deps.materials,
      jobs: deps.jobs,
    }),
    materials: deps.materials,
    conceptLinks: createConceptLinkService({
      links: persistence.conceptLinks,
      events: persistence.events,
      sessions,
      clock,
    }),
    conceptSuggestions: createConceptSuggestionService({
      embedder: deps.conceptEmbedder,
      links: persistence.conceptLinks,
      events: persistence.events,
      sessions,
      ids: persistence.linkIds,
    }),
    clock,
  };
}
