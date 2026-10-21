import { z } from "zod";
import {
  ParseError,
  type DocumentParser,
  type ParsedBlock,
  type ParsedDocument,
} from "../../ports/document-parser.js";
import { EmbeddingUnavailable, type EmbeddingModel } from "../../ports/embedding.js";
import type { BlobStore } from "../../ports/blob-store.js";
import type { ErasureStore } from "../../ports/erasure-store.js";
import type { JobContext, JobHandler } from "../../ports/jobs.js";
import type { AporiaMetrics } from "../../ports/metrics.js";
import type {
  ChunkInput,
  CompleteMaterialInput,
  MaterialRecord,
  MaterialsStore,
} from "../../ports/materials-store.js";
import type { MaterialKind, MaterialOutline, MaterialOutliner } from "../../ports/materials.js";
import { DEFAULT_MAX_ATTEMPTS } from "../jobs/queue.js";
import { promptCharBudget } from "../prompt-budget.js";
import { INGEST_EMBED_BATCH, MATERIAL_MAX_BYTES } from "./limits.js";
import { originalAad, OriginalUnreadable, type OriginalCipher } from "./originals.js";
import { sealVector, type SealCipher } from "./vectors.js";

/** Characters of the document text the outliner sees. */
const EXCERPT_CHARS = 2000;
const MAX_HEADING_LEVEL = 6;

const PayloadSchema = z.object({ materialId: z.string().min(1).max(64) });

export interface IngestPayload {
  readonly materialId: string;
}

/** One chunk before embedding. The chunker (`chunkDocument`) produces these from a parsed document. */
export type ChunkDraft = Omit<ChunkInput, "ordinal" | "embedding">;

export type ChunkDocument = (document: ParsedDocument) => readonly ChunkDraft[];

export interface IngestDeps {
  readonly store: Pick<MaterialsStore, "markProcessing" | "get" | "complete" | "fail">;
  readonly blobs: Pick<BlobStore, "open">;
  readonly parsers: Readonly<Record<MaterialKind, DocumentParser>>;
  readonly chunk: ChunkDocument;
  readonly embedder: EmbeddingModel;
  readonly cipher: SealCipher;
  /** Opens the sealed original (ADR-042, encrypted at rest). */
  readonly originals: OriginalCipher;
  /** Read just before the commit. A pending account erasure stops the run, so no chunks land during the grace period. */
  readonly erasures: Pick<ErasureStore, "hasPendingAccountErasure">;
  readonly outliner: MaterialOutliner;
  readonly metrics?: Pick<AporiaMetrics, "materialIngests" | "materialIngestDuration">;
  readonly now: () => number;
  /** Attempt limit the job was enqueued with. Defaults to the queue default, so an enqueue without options matches. */
  readonly maxAttempts?: number;
}

type Outcome = "ready" | "failed" | "aborted";

interface Run {
  readonly deps: IngestDeps;
  readonly ctx: JobContext;
  readonly record: MaterialRecord;
  /** True when this attempt is the job's last. Only then may a retryable error end the material as failed. */
  readonly lastAttempt: boolean;
}

/** A failure that retrying cannot fix. The material is marked failed with `code` and the job succeeds. */
class TerminalFailure extends Error {
  readonly code: string;

  constructor(code: string) {
    super(`material ingest failed: ${code}`);
    this.name = "TerminalFailure";
    this.code = code;
  }
}

/** The run stopped before committing: the material was removed, or its owner is erasing the account. Nothing is written. */
class Abandoned extends Error {
  readonly reason: "removed" | "erasure-pending";

  constructor(reason: "removed" | "erasure-pending") {
    super(`material ingest abandoned: ${reason}`);
    this.name = "Abandoned";
    this.reason = reason;
  }
}

/**
 * Handler of the material ingest job: parse, chunk, embed, seal and outline one queued material. Retryable errors
 * rethrow until the last attempt; terminal ones mark the material failed. A run that finds its material not queued
 * (a duplicate delivery) is counted as skipped. A run that finds the material removed, or the owner's account erasure
 * pending, before its commit ends as aborted and succeeds without retrying.
 */
export function createIngestHandler(deps: IngestDeps): JobHandler<IngestPayload> {
  const maxAttempts = deps.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  return async (job, ctx) => {
    const { materialId } = PayloadSchema.parse(job.payload);
    const startedMs = deps.now();
    const started = await deps.store.markProcessing(job.ownerId, materialId);
    const record = await deps.store.get(job.ownerId, materialId);
    // A retry finds its own row already processing, so it resumes. Any other row that is not queued is a duplicate.
    if (!started && record?.status !== "processing") {
      count(deps, record?.kind ?? "unknown", "skipped");
      return null;
    }
    if (record === undefined) return null;
    const outcome = await execute({ deps, ctx, record, lastAttempt: job.attempt >= maxAttempts });
    recordRun(deps, record.kind, outcome, startedMs);
    return null;
  };
}

async function execute(run: Run): Promise<Outcome> {
  try {
    await ingestRecord(run);
    return "ready";
  } catch (error) {
    if (error instanceof Abandoned) return abandon(run, error);
    if (error instanceof TerminalFailure) return failWith(run, error.code);
    if (run.ctx.signal.aborted || !run.lastAttempt) throw error;
    return failWith(
      run,
      error instanceof EmbeddingUnavailable ? "embedding-unavailable" : "ingest-failed",
    );
  }
}

async function ingestRecord(run: Run): Promise<void> {
  const { deps } = run;
  const bytes = await loadBytes(run);
  const document = await parseBytes(run, bytes);
  const drafts = deps.chunk(document);
  if (drafts.length === 0) throw new TerminalFailure("empty-document");
  const vectors = await embedAll(run, drafts);
  const chunks = await sealChunks(run, drafts, vectors);
  const { summary, outline } = await outlineOf(run, document);
  await commit(run, { summary, outline, chunks });
}

/**
 * Re-checks just before the commit that the material still exists and the owner has no pending account erasure. The
 * erasure job deletes rows and then blobs, so a commit that loses the race finds no row and writes nothing.
 */
async function commit({ deps, record }: Run, input: CompleteMaterialInput): Promise<void> {
  if ((await deps.store.get(record.ownerId, record.id)) === undefined)
    throw new Abandoned("removed");
  if (await deps.erasures.hasPendingAccountErasure(record.ownerId))
    throw new Abandoned("erasure-pending");
  await deps.store.complete(record.ownerId, record.id, input);
}

async function failWith({ deps, record }: Run, code: string): Promise<Outcome> {
  await deps.store.fail(record.ownerId, record.id, code);
  return "failed";
}

/**
 * An account erasure pending during the run would otherwise leave the row processing until the purge removes it, so the
 * row is failed with a reason. If the erasure is cancelled, the learner sees a failed material and can delete it.
 */
async function abandon({ deps, record }: Run, error: Abandoned): Promise<Outcome> {
  if (error.reason === "erasure-pending")
    await deps.store.fail(record.ownerId, record.id, "erasure-pending");
  return "aborted";
}

async function loadBytes({ deps, record }: Run): Promise<Uint8Array> {
  const blob = await deps.blobs.open(record.blobKey);
  if (blob === undefined) throw new TerminalFailure("blob-missing");
  if (blob.sizeBytes > deps.originals.sealedLength(MATERIAL_MAX_BYTES))
    throw new TerminalFailure("too-large");
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    for await (const part of deps.originals.open(
      originalAad(record.ownerId, record.id),
      blob.chunks,
    )) {
      total += part.byteLength;
      if (total > MATERIAL_MAX_BYTES) throw new TerminalFailure("too-large");
      parts.push(part);
    }
  } catch (error) {
    if (error instanceof OriginalUnreadable) throw new TerminalFailure("original-unreadable");
    throw error;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

async function parseBytes({ deps, record }: Run, bytes: Uint8Array): Promise<ParsedDocument> {
  try {
    return await deps.parsers[record.kind].parse({
      bytes,
      mime: record.mime,
      filename: record.title,
    });
  } catch (error) {
    if (error instanceof ParseError) throw new TerminalFailure(error.code);
    throw error;
  }
}

/** Embeds the chunks in batches. Progress is reported after each batch, as a fraction of the chunk count. */
async function embedAll(
  { deps, ctx }: Run,
  drafts: readonly ChunkDraft[],
): Promise<readonly Float32Array[]> {
  const vectors: Float32Array[] = [];
  for (let start = 0; start < drafts.length; start += INGEST_EMBED_BATCH) {
    const batch = drafts.slice(start, start + INGEST_EMBED_BATCH).map((draft) => draft.content);
    const embedded = await deps.embedder.embed(batch, ctx.signal);
    if (embedded.length !== batch.length) {
      throw new EmbeddingUnavailable(
        `embedding returned ${String(embedded.length)} vectors for ${String(batch.length)} inputs`,
      );
    }
    vectors.push(...embedded);
    await ctx.progress(vectors.length / drafts.length);
  }
  return vectors;
}

async function sealChunks(
  { deps, record }: Run,
  drafts: readonly ChunkDraft[],
  vectors: readonly Float32Array[],
): Promise<ChunkInput[]> {
  const chunks: ChunkInput[] = [];
  for (const [ordinal, draft] of drafts.entries()) {
    const vector = requireAt(vectors, ordinal);
    const embedding = await sealVector(deps.cipher, record.ownerId, vector, deps.embedder.model);
    chunks.push({
      ordinal,
      sectionPath: draft.sectionPath,
      kind: draft.kind,
      page: draft.page,
      content: draft.content,
      embedding,
    });
  }
  return chunks;
}

/** Summary and outline are best effort: an outliner failure leaves the material ready without them. */
async function outlineOf(
  { deps, record, ctx }: Run,
  document: ParsedDocument,
): Promise<MaterialOutline> {
  const text = document.blocks.map(blockText).join("\n\n");
  try {
    return await deps.outliner.outline(
      {
        title: record.title,
        kind: record.kind,
        headings: headingsOf(document),
        excerpt: text.slice(0, EXCERPT_CHARS),
      },
      ctx.signal,
    );
  } catch {
    return { summary: null, outline: [] };
  }
}

/**
 * The document's headings in order, cut where the outliner's input budget runs out (the excerpt takes its share first),
 * so a long document cannot overflow `material.outline`. The outline then covers the start of the document.
 */
function headingsOf(document: ParsedDocument): string[] {
  const budget = promptCharBudget("material.outline") - EXCERPT_CHARS;
  const lines: string[] = [];
  let chars = 0;
  for (const block of document.blocks) {
    if (block.kind !== "heading") continue;
    const line = headingLine(block);
    if (chars + line.length > budget) break;
    lines.push(line);
    chars += line.length;
  }
  return lines;
}

/** Headings are rendered as markdown-style lines so their depth reaches the outliner through the flat `headings` list. */
function headingLine(block: ParsedBlock): string {
  const depth = Math.min(MAX_HEADING_LEVEL, Math.max(1, block.level ?? 1));
  return `${"#".repeat(depth)} ${block.text.replace(/\s+/gu, " ").trim()}`;
}

function blockText(block: ParsedBlock): string {
  return block.kind === "heading" ? headingLine(block) : block.text;
}

function requireAt<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new RangeError(`no item at index ${String(index)}`);
  return item;
}

function recordRun(
  deps: IngestDeps,
  kind: MaterialKind,
  outcome: Outcome,
  startedMs: number,
): void {
  count(deps, kind, outcome);
  deps.metrics?.materialIngestDuration.observe((deps.now() - startedMs) / 1000);
}

function count(deps: IngestDeps, kind: string, outcome: string): void {
  deps.metrics?.materialIngests.inc({ kind, outcome });
}
