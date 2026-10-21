import { createDefaultSections } from "../application/export/sections.js";
import { createExportService, type ExportService } from "../application/export/export-service.js";
import { createSectionRegistry } from "../application/export/section-registry.js";
import type { AppConfig } from "../config.js";
import { createLocalBlobStore } from "../infrastructure/blob/local-blob-store.js";
import { createMemoryBlobStore } from "../infrastructure/memory/blob-store.js";
import type { AuthStore } from "../ports/auth-store.js";
import type { BlobStore } from "../ports/blob-store.js";
import type { JobQueue } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { ExportSection } from "../ports/export.js";
import type { Persistence } from "../ports/persistence.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ExportCompositionDeps {
  readonly persistence: Persistence;
  readonly accounts: AuthStore;
  readonly jobs: JobQueue;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  /** Replaces the bundle store (tests). Production leaves it out and gets the store the persistence mode implies. */
  readonly blobs?: BlobStore | undefined;
  /** Sections owned by other modules (the materials records, ADR-042). They follow the default sections. */
  readonly extraSections?: readonly ExportSection[] | undefined;
}

/** Memory persistence keeps bundles in process; every other mode writes them under APORIA_EXPORT_DIR. */
export function selectBlobStore(config: AppConfig): BlobStore {
  if (config.APORIA_PERSISTENCE === "memory") return createMemoryBlobStore();
  return createLocalBlobStore({ root: config.APORIA_EXPORT_DIR });
}

/** Builds the export service with the default sections. Extra sections are passed through the registry, not here. */
export function composeExports(config: AppConfig, deps: ExportCompositionDeps): ExportService {
  const { persistence } = deps;
  const sections = createSectionRegistry([
    ...createDefaultSections({
      threads: persistence.threads,
      sessions: persistence.sessions,
      moments: persistence.moments,
      events: persistence.events,
      consents: persistence.consents,
      tutor: persistence.tutor,
      accounts: deps.accounts,
    }),
    ...(deps.extraSections ?? []),
  ]);
  return createExportService({
    exports: persistence.exports,
    blobs: deps.blobs ?? selectBlobStore(config),
    jobs: deps.jobs,
    sections,
    clock: deps.clock,
    ids: deps.ids,
    logger: deps.logger,
    ttlMs: config.APORIA_EXPORT_TTL_DAYS * DAY_MS,
  });
}
