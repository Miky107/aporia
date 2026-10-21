import { EMBEDDING_DIMENSIONS } from "@aporia/db";
import type { ModelRuntime, RunContext } from "@aporia/model-runtime";
import { materialOutlineTask } from "@aporia/tutor";
import { chunkDocument } from "../application/materials/chunker.js";
import { eraseOwnerMaterials, type EraseOwnerMaterials } from "../application/materials/erase.js";
import {
  createMaterialOriginalsSection,
  createMaterialsExportSection,
} from "../application/materials/export-section.js";
import { createIngestHandler, type IngestPayload } from "../application/materials/ingest.js";
import { createHeadingOutliner } from "../application/materials/outliner.js";
import { createMaterialsIntake, type RepositoryCloner } from "../application/materials/intake.js";
import type { OrphanSweepDeps } from "../application/materials/orphan-sweep.js";
import type { OriginalCipher } from "../application/materials/originals.js";
import { createMaterialsReader } from "../application/materials/reader.js";
import { createMaterialsSearch } from "../application/materials/search.js";
import type { SealCipher } from "../application/materials/vectors.js";
import type { FileSetSection, RecordSection } from "../ports/export.js";
import type { ErasureStore } from "../ports/erasure-store.js";
import { EmbeddingUnavailable, type EmbeddingModel } from "../ports/embedding.js";
import type { BlobStore } from "../ports/blob-store.js";
import type { JobHandler, JobQueue } from "../ports/jobs.js";
import type { Logger } from "../ports/observability.js";
import type { MaterialsStore } from "../ports/materials-store.js";
import type { AporiaMetrics } from "../ports/metrics.js";
import type { MaterialOutliner, MaterialsReader, MaterialsService } from "../ports/materials.js";
import type { Clock, IdGenerator } from "../ports/runtime.js";
import type { UrlPolicy } from "../ports/url-policy.js";
import { createDocumentParsers } from "../infrastructure/parsing/index.js";
import { createFakeEmbeddingModel } from "../infrastructure/embedding/fake-embedding.js";
import { createOllamaEmbeddingModel } from "../infrastructure/embedding/ollama-embedding.js";
import { createGitCloneRunner } from "../infrastructure/git/clone-runner.js";
import { createBlobCipher } from "../infrastructure/crypto/blob-cipher.js";
import { openEnvelope, sealEnvelope } from "../infrastructure/crypto/envelope.js";
import {
  resolveDbKeyring,
  resolveMemoryKeyring,
  type Keyring,
  type VaultKeySettings,
} from "../infrastructure/crypto/keyring.js";
import {
  createLlmOutliner,
  type RunOutlineTask,
} from "../infrastructure/materials/llm-outliner.js";
import { createUrlFetcher } from "../infrastructure/url/url-fetch.js";

/** A materials outline is one short task; it gets its own budget and still honours the job's signal. */
export const MATERIAL_OUTLINE_TIMEOUT_MS = 60_000;

/** Stored with each sealed vector. The envelope already names the vault key; this number versions the format. */
const SEAL_FORMAT_VERSION = 1;

export interface MaterialsCompositionDeps {
  readonly store: MaterialsStore;
  /** Durable (db) or process-local storage. Decides whether the deterministic fake embedder may be used. */
  readonly durable: boolean;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly policy: UrlPolicy;
  readonly runtime: ModelRuntime;
  readonly tenancy: RunContext["tenancy"];
  readonly metrics: AporiaMetrics;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly logger: Logger;
  readonly embedding: {
    readonly baseUrl: string | undefined;
    readonly model: string;
    readonly devFake?: boolean;
  };
  readonly vaultKeys: VaultKeySettings;
  /** Account erasure tombstones. Read before a material commits, so an erasing account's material never lands. */
  readonly erasures: Pick<ErasureStore, "hasPendingAccountErasure">;
  /** Git clone runner. Defaults to the production runner; tests inject a fake. */
  readonly git?: RepositoryCloner;
}

export interface MaterialsComposition {
  /** Write and read operations for the HTTP routes. */
  readonly service: MaterialsService;
  /** Owner-scoped read model for the tutor and the notebook. */
  readonly reader: MaterialsReader;
  /** The `materials.ingest` job handler. Registered on the shared worker by the root composition. */
  readonly ingestHandler: JobHandler<IngestPayload>;
  /** The `materials` records section of the export bundle (ADR-042). */
  readonly exportSection: RecordSection;
  /** The `materials-original` file set: one entry per original (ADR-025 section 1). */
  readonly originalsExportSection: FileSetSection;
  /** Erasure of one owner's materials, rows first and then blobs (ADR-025 section 2). */
  readonly eraseOwner: EraseOwnerMaterials;
  /** Inputs of the daily orphan sweep. Register the handler, and bootstrap once per process when durable. */
  readonly orphanSweep: OrphanSweepDeps;
}

/** Builds every materials adapter and use case from one set of dependencies, so the blob store and keys are shared. */
export function composeMaterials(deps: MaterialsCompositionDeps): MaterialsComposition {
  const keyring = deps.durable
    ? resolveDbKeyring(deps.vaultKeys, deps.logger)
    : resolveMemoryKeyring(deps.vaultKeys, deps.logger);
  const cipher = sealCipherFor(keyring);
  const originals = originalCipherFor(keyring);
  const embedder = selectEmbedder(deps);
  const outliner = selectOutliner(deps);
  const search = createMaterialsSearch({ store: deps.store, embedder, cipher });
  const intake = createMaterialsIntake({
    store: deps.store,
    blobs: deps.blobs,
    jobs: deps.jobs,
    urls: createUrlFetcher({ policy: deps.policy }),
    policy: deps.policy,
    git: deps.git ?? createGitCloneRunner(),
    ids: deps.ids,
    clock: deps.clock,
    metrics: deps.metrics,
    originals,
  });
  return {
    service: { ...intake, search },
    reader: createMaterialsReader({ store: deps.store, search }),
    ingestHandler: createIngestHandler({
      store: deps.store,
      blobs: deps.blobs,
      parsers: createDocumentParsers(),
      chunk: (document) => chunkDocument(document),
      embedder,
      cipher,
      originals,
      erasures: deps.erasures,
      outliner,
      metrics: deps.metrics,
      now: () => deps.clock.now().getTime(),
    }),
    exportSection: createMaterialsExportSection({ store: deps.store }),
    originalsExportSection: createMaterialOriginalsSection({
      store: deps.store,
      blobs: deps.blobs,
      originals,
    }),
    eraseOwner: eraseOwnerMaterials({ store: deps.store, blobs: deps.blobs }),
    orphanSweep: {
      store: deps.store,
      blobs: deps.blobs,
      jobs: deps.jobs,
      clock: deps.clock,
      logger: deps.logger,
    },
  };
}

/**
 * Seals original files with the vault keys (AES-GCM, streamed in frames; ADR-042). Without keys every call throws before
 * any byte is written, so an original can never be stored in plaintext.
 */
export function originalCipherFor(keyring: Keyring | undefined): OriginalCipher {
  if (keyring === undefined) return REFUSED_ORIGINALS;
  return createBlobCipher(keyring);
}

const REFUSED_ORIGINALS: OriginalCipher = {
  sealedLength: () => refuseOriginals(),
  seal: () => refuseOriginals(),
  open: () => refuseOriginals(),
};

function refuseOriginals(): never {
  throw new Error("original files cannot be sealed: no vault key is configured");
}

/**
 * Seals materials with the vault keys: AES-256-GCM under the active key, with the learner id as associated data, so a
 * value sealed for one learner does not open for another. With no keys configured every seal fails, so no plaintext
 * vector can reach storage.
 */
export function sealCipherFor(keyring: Keyring | undefined): SealCipher {
  if (keyring === undefined) {
    const refused = (): Promise<never> =>
      Promise.reject(new Error("materials cannot be sealed: no vault key is configured"));
    return { encrypt: refused, decrypt: refused };
  }
  return {
    encrypt: (learnerId, plaintext) =>
      Promise.resolve().then(() => ({
        keyVersion: SEAL_FORMAT_VERSION,
        ciphertext: sealWithKeyring(keyring, learnerId, plaintext),
      })),
    decrypt: (learnerId, field) =>
      Promise.resolve().then(() => openWithKeyring(keyring, learnerId, field.ciphertext)),
  };
}

function selectEmbedder(deps: MaterialsCompositionDeps): EmbeddingModel {
  const { baseUrl, model } = deps.embedding;
  if (baseUrl !== undefined) {
    return createOllamaEmbeddingModel({ baseUrl, model, dimensions: EMBEDDING_DIMENSIONS });
  }
  // The deterministic fake is for process-local runs and tests only. A durable deployment without a backend refuses
  // instead, so ingest ends material as embedding-unavailable rather than storing vectors that mean nothing.
  if (!deps.durable || deps.embedding.devFake === true) return createFakeEmbeddingModel();
  return {
    model: "unconfigured",
    dimensions: EMBEDDING_DIMENSIONS,
    embed: () => Promise.reject(new EmbeddingUnavailable("no embedding backend is configured")),
  };
}

/** The summary and outline task, with the heading outline as the fallback for any failure but an abort. */
function selectOutliner(deps: MaterialsCompositionDeps): MaterialOutliner {
  const heading = createHeadingOutliner();
  const run: RunOutlineTask = (task, input, signal) =>
    deps.runtime.run(task, input, {
      sessionId: deps.ids.next(),
      turnId: deps.ids.next(),
      assembled: { blocks: [] },
      signal: AbortSignal.any([signal, AbortSignal.timeout(MATERIAL_OUTLINE_TIMEOUT_MS)]),
      tenancy: deps.tenancy,
      aiMode: "live",
    });
  const llm = createLlmOutliner({ task: materialOutlineTask, run });
  return {
    async outline(input, signal) {
      try {
        return await llm.outline(input, signal);
      } catch (error) {
        if (signal?.aborted === true) throw error;
        deps.logger.warn({ error: String(error) }, "material outline failed; using headings only");
        return heading.outline(input, signal);
      }
    },
  };
}

function aadFor(learnerId: string): Buffer {
  return Buffer.from(`materials:${learnerId}`, "utf8");
}

function sealWithKeyring(keyring: Keyring, learnerId: string, plaintext: string): string {
  return sealEnvelope(keyring, aadFor(learnerId), Buffer.from(plaintext, "utf8"));
}

function openWithKeyring(keyring: Keyring, learnerId: string, envelope: string): string {
  return openEnvelope(keyring, aadFor(learnerId), envelope).toString("utf8");
}
