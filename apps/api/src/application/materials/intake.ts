import { createHash, type Hash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BlobStore } from "../../ports/blob-store.js";
import type { JobQueue } from "../../ports/jobs.js";
import type {
  MaterialAccepted,
  MaterialKind,
  MaterialOrigin,
  MaterialsService,
  MaterialUpload,
} from "../../ports/materials.js";
import type { MaterialsStore } from "../../ports/materials-store.js";
import type { AporiaMetrics } from "../../ports/metrics.js";
import type { Clock, IdGenerator } from "../../ports/runtime.js";
import type { UrlPolicy } from "../../ports/url-policy.js";
import { oneChunk } from "../export/one-chunk.js";
import { MaterialRejected } from "./errors.js";
import { originalAad, type OriginalCipher } from "./originals.js";
import {
  GIT_MAX_BUNDLE_BYTES,
  GIT_MAX_FILE_BYTES,
  GIT_MAX_FILES,
  MATERIAL_LIST_MAX,
  MATERIAL_MAX_BYTES,
  MATERIAL_SNIFF_BYTES,
  MATERIAL_TITLE_MAX,
} from "./limits.js";
import { sniffMaterial, splitFilename, type SniffedMaterial } from "./sniff.js";
import { toMaterialView } from "./view.js";

/** Job kind consumed by the ingest handler (ADR-042 section 10). */
export const MATERIALS_INGEST_JOB = "materials.ingest";

const DEFAULT_TITLE = "Untitled material";
const REF_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/u;

/** Prefix of every material blob key. The orphan sweep lists by it, so it must never match another kind of object. */
export const MATERIAL_BLOB_PREFIX = "material-";

/** Blob key for a material. A single segment, because the blob adapters reject any key that contains "/". */
export function materialBlobKey(id: string): string {
  return `${MATERIAL_BLOB_PREFIX}${id}`;
}

/** Structural shape of the URL fetcher, so the application layer does not import infrastructure. */
export interface FetchedSource {
  readonly url: string;
  readonly contentType: string | undefined;
  readonly chunks: AsyncIterable<Uint8Array>;
}

/** Structural shape of the git clone runner. */
export interface RepositoryCloner {
  clone(request: {
    readonly url: string;
    readonly ref?: string;
    readonly destination: string;
  }): Promise<void>;
}

export interface MaterialsIntakeDeps {
  readonly store: MaterialsStore;
  readonly blobs: BlobStore;
  readonly jobs: JobQueue;
  readonly urls: { fetch(raw: string): Promise<FetchedSource> };
  readonly policy: UrlPolicy;
  readonly git: RepositoryCloner;
  readonly ids: IdGenerator;
  readonly clock: Clock;
  readonly metrics: Pick<AporiaMetrics, "materialUploads">;
  /** Seals the original on its way to the blob store. The row keeps the plaintext size and sha256. */
  readonly originals: OriginalCipher;
  /** Parent directory for clones. Defaults to the OS temp directory. */
  readonly scratchRoot?: string;
}

/** Write-side operations. `search` belongs to the read side and is composed in separately. */
export type MaterialsIntake = Omit<MaterialsService, "search">;

/** What the store path needs from any origin: the title candidate, the file name hint, and the byte stream. */
interface IntakeSource {
  readonly origin: MaterialOrigin;
  readonly originUrl: string | null;
  readonly title: string;
  readonly filename: string | undefined;
  readonly contentType: string | undefined;
  readonly body: AsyncIterable<Uint8Array>;
}

interface Admitted {
  readonly source: IntakeSource;
  readonly kind: MaterialKind;
  readonly mime: string;
  readonly body: AsyncIterable<Uint8Array>;
}

interface Peeked {
  readonly head: Uint8Array;
  readonly body: AsyncIterable<Uint8Array>;
}

interface RepoSection {
  readonly path: string;
  readonly section: string;
}

interface Collector {
  readonly sections: RepoSection[];
  bytes: number;
}

export function createMaterialsIntake(deps: MaterialsIntakeDeps): MaterialsIntake {
  return {
    upload: (ownerId, upload) =>
      measured(deps, "upload", () => storeMaterial(deps, ownerId, uploadSource(upload))),
    importUrl: (ownerId, url) => measured(deps, "url", () => importUrl(deps, ownerId, url)),
    importGit: (ownerId, input) => measured(deps, "git", () => importGit(deps, ownerId, input)),
    list: async (ownerId, limit) =>
      (await deps.store.list(ownerId, Math.min(limit, MATERIAL_LIST_MAX))).map(toMaterialView),
    get: async (ownerId, materialId) => {
      const record = await deps.store.get(ownerId, materialId);
      return record === undefined ? undefined : toMaterialView(record);
    },
    remove: (ownerId, materialId) => removeMaterial(deps, ownerId, materialId),
  };
}

async function measured(
  deps: MaterialsIntakeDeps,
  origin: MaterialOrigin,
  run: () => Promise<MaterialAccepted>,
): Promise<MaterialAccepted> {
  try {
    const accepted = await run();
    deps.metrics.materialUploads.inc({
      origin,
      outcome: accepted.created ? "created" : "duplicate",
    });
    return accepted;
  } catch (error) {
    deps.metrics.materialUploads.inc({ origin, outcome: outcomeOf(error) });
    throw error;
  }
}

function outcomeOf(error: unknown): string {
  return error instanceof MaterialRejected ? error.code : "error";
}

function uploadSource(upload: MaterialUpload): IntakeSource {
  return {
    origin: "upload",
    originUrl: null,
    title: splitFilename(upload.filename).stem,
    filename: upload.filename,
    contentType: upload.contentType,
    body: upload.body,
  };
}

async function importUrl(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  raw: string,
): Promise<MaterialAccepted> {
  const fetched = await deps.urls.fetch(raw);
  const final = new URL(fetched.url);
  return storeMaterial(deps, ownerId, {
    origin: "url",
    originUrl: storedOrigin(final),
    title: stemOf(lastSegment(final)) ?? final.hostname,
    filename: lastSegment(final),
    contentType: fetched.contentType,
    body: fetched.chunks,
  });
}

async function importGit(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  input: { readonly url: string; readonly ref?: string },
): Promise<MaterialAccepted> {
  const url = parseGitUrl(input.url);
  const ref = checkRef(input.ref);
  await refuseBlocked(url, deps.policy);
  const workDir = await mkdtemp(join(deps.scratchRoot ?? tmpdir(), "aporia-git-"));
  try {
    const destination = join(workDir, "repo");
    await deps.git.clone(
      ref === undefined ? { url: url.href, destination } : { url: url.href, ref, destination },
    );
    const repo = await collectRepository(destination);
    if (repo.count === 0) {
      throw new MaterialRejected("empty", "The repository has no text files to import.");
    }
    const name = repoName(url);
    return await storeMaterial(deps, ownerId, {
      origin: "git",
      originUrl: storedOrigin(url),
      title: name,
      filename: `${name}.md`,
      contentType: "text/markdown",
      body: oneChunk(() => new TextEncoder().encode(repo.text)),
    });
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function removeMaterial(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  materialId: string,
): Promise<boolean> {
  const removed = await deps.store.remove(ownerId, materialId);
  if (removed === undefined) return false;
  await deps.blobs.delete(removed.blobKey);
  return true;
}

/**
 * Sniffs the head, then streams the whole body into the blob store while hashing it. A duplicate deletes the new object and
 * returns the existing material. Any failure after the head is read closes the source.
 */
async function storeMaterial(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  source: IntakeSource,
): Promise<MaterialAccepted> {
  const iterator = source.body[Symbol.asyncIterator]();
  try {
    const peeked = await peekHead(iterator);
    const sniffed = admit(peeked.head, source);
    return await persist(deps, ownerId, { source, body: peeked.body, ...sniffed });
  } catch (error) {
    await iterator.return?.();
    throw error;
  }
}

/** Reads until the sniff window is full or the body ends. The bytes read are replayed in front of the rest. */
async function peekHead(iterator: AsyncIterator<Uint8Array>): Promise<Peeked> {
  const prefix: Uint8Array[] = [];
  let size = 0;
  let ended = false;
  while (size < MATERIAL_SNIFF_BYTES) {
    const next = await iterator.next();
    if (next.done === true) {
      ended = true;
      break;
    }
    prefix.push(next.value);
    size += next.value.byteLength;
  }
  return { head: concat(prefix, size), body: replay(prefix, iterator, ended) };
}

function admit(head: Uint8Array, source: IntakeSource): SniffedMaterial {
  if (head.byteLength === 0) throw new MaterialRejected("empty", "The file is empty.");
  const sniffed = sniffMaterial({
    head,
    filename: source.filename,
    contentType: source.contentType,
  });
  if (sniffed === undefined) {
    throw new MaterialRejected(
      "unsupported-type",
      "This file type is not supported. Use PDF, HTML, Markdown, plain text or source code.",
    );
  }
  return sniffed;
}

async function persist(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  admitted: Admitted,
): Promise<MaterialAccepted> {
  const id = deps.ids.next();
  const blobKey = materialBlobKey(id);
  const digest = createHash("sha256");
  const plaintext: { sizeBytes: number } = { sizeBytes: 0 };
  const sealed = deps.originals.seal(
    originalAad(ownerId, id),
    measure(admitted.body, digest, plaintext),
  );
  // put drains the stream before it resolves, so the tally is complete once it returns.
  await deps.blobs.put(blobKey, sealed);
  const result = await deps.store.createOrFind({
    id,
    ownerId,
    title: clampTitle(admitted.source.title),
    kind: admitted.kind,
    origin: admitted.source.origin,
    originUrl: admitted.source.originUrl,
    mime: admitted.mime,
    sizeBytes: plaintext.sizeBytes,
    sha256: digest.digest("hex"),
    blobKey,
    createdAt: deps.clock.now().toISOString(),
  });
  if (!result.created) {
    await deps.blobs.delete(blobKey);
    return { created: false, material: toMaterialView(result.material) };
  }
  await enqueueIngest(deps, ownerId, result.material.id, blobKey);
  return { created: true, material: toMaterialView(result.material) };
}

/** Undoes the row and the object when the ingest job cannot be queued, so no material is left stuck in queued. */
async function enqueueIngest(
  deps: MaterialsIntakeDeps,
  ownerId: string,
  materialId: string,
  blobKey: string,
): Promise<void> {
  try {
    await deps.jobs.enqueue(
      MATERIALS_INGEST_JOB,
      ownerId,
      { materialId },
      { dedupeKey: `material:${materialId}` },
    );
  } catch (error) {
    await deps.store.remove(ownerId, materialId);
    await deps.blobs.delete(blobKey);
    throw error;
  }
}

/** Counts and hashes the plaintext as it passes, so the row records the original's size and digest. */
async function* measure(
  chunks: AsyncIterable<Uint8Array>,
  digest: Hash,
  tally: { sizeBytes: number },
): AsyncGenerator<Uint8Array> {
  for await (const chunk of chunks) {
    tally.sizeBytes += chunk.byteLength;
    if (tally.sizeBytes > MATERIAL_MAX_BYTES) {
      throw tooLarge(`The file is larger than ${String(MATERIAL_MAX_BYTES / 1024 / 1024)} MiB.`);
    }
    digest.update(chunk);
    yield chunk;
  }
}

async function* replay(
  prefix: readonly Uint8Array[],
  iterator: AsyncIterator<Uint8Array>,
  ended: boolean,
): AsyncGenerator<Uint8Array> {
  yield* prefix;
  if (ended) return;
  let next = await iterator.next();
  while (next.done !== true) {
    yield next.value;
    next = await iterator.next();
  }
}

function concat(parts: readonly Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function tooLarge(message: string): MaterialRejected {
  return new MaterialRejected("too-large", message);
}

function gitNotAllowed(
  message = "Only https repositories without credentials can be imported.",
): MaterialRejected {
  return new MaterialRejected("git-url-not-allowed", message);
}

function parseGitUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw gitNotAllowed();
  }
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "")
    throw gitNotAllowed();
  return url;
}

function checkRef(ref: string | undefined): string | undefined {
  const trimmed = ref?.trim();
  if (trimmed === undefined || trimmed === "") return undefined;
  if (!REF_PATTERN.test(trimmed) || trimmed.includes("..")) {
    throw gitNotAllowed("The branch or tag name is not valid.");
  }
  return trimmed;
}

async function refuseBlocked(url: URL, policy: UrlPolicy): Promise<void> {
  const violations = await policy.violations(url.href);
  if (violations.length > 0) {
    throw new MaterialRejected("url-blocked", "This address is not allowed.", violations);
  }
}

/** The address kept on the record: no user, query or fragment (ADR-042 section 4). */
function storedOrigin(url: URL): string {
  const copy = new URL(url.href);
  copy.username = "";
  copy.password = "";
  copy.search = "";
  copy.hash = "";
  return copy.href;
}

function lastSegment(url: URL): string | undefined {
  const segment = url.pathname
    .split("/")
    .filter((part) => part !== "")
    .at(-1);
  if (segment === undefined) return undefined;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function stemOf(name: string | undefined): string | undefined {
  if (name === undefined) return undefined;
  const { stem } = splitFilename(name);
  return stem === "" ? undefined : stem;
}

function repoName(url: URL): string {
  const name = lastSegment(url)?.replace(/\.git$/u, "") ?? "";
  return name === "" ? "repository" : name;
}

function clampTitle(raw: string): string {
  const cleaned = raw
    .replace(/\p{Cc}/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (cleaned === "") return DEFAULT_TITLE;
  return Array.from(cleaned).slice(0, MATERIAL_TITLE_MAX).join("");
}

/**
 * Renders a clone as one markdown document, with a `# <path>` heading per file in path order (ADR-042 section 5). Symlinks,
 * the .git directory, binary files, PDFs and files over the per-file cap are skipped. Too many files or bytes is a refusal,
 * never a silent truncation.
 */
async function collectRepository(
  root: string,
): Promise<{ readonly count: number; readonly text: string }> {
  const collector: Collector = { sections: [], bytes: 0 };
  await walk(root, "", collector);
  const sorted = [...collector.sections].sort(byPath);
  return { count: sorted.length, text: sorted.map((entry) => entry.section).join("") };
}

async function walk(root: string, relative: string, collector: Collector): Promise<void> {
  const entries = await readdir(join(root, relative), { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === ".git") continue;
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory()) await walk(root, path, collector);
    else if (entry.isFile()) await include(join(root, path), path, collector);
  }
}

async function include(absolute: string, path: string, collector: Collector): Promise<void> {
  const text = await readText(absolute, path);
  if (text === undefined) return;
  if (collector.sections.length >= GIT_MAX_FILES) {
    throw tooLarge(`The repository has more than ${String(GIT_MAX_FILES)} text files.`);
  }
  const section = renderSection(path, text);
  collector.sections.push({ path, section });
  collector.bytes += utf8Length(section);
  if (collector.bytes > GIT_MAX_BUNDLE_BYTES) {
    throw tooLarge(
      `The text of the repository is larger than ${String(GIT_MAX_BUNDLE_BYTES / 1024 / 1024)} MiB.`,
    );
  }
}

async function readText(absolute: string, path: string): Promise<string | undefined> {
  if ((await stat(absolute)).size > GIT_MAX_FILE_BYTES) return undefined;
  const bytes = await readFile(absolute);
  if (bytes.includes(0)) return undefined;
  const sniffed = sniffMaterial({ head: bytes, filename: path, contentType: undefined });
  if (sniffed === undefined || sniffed.kind === "pdf") return undefined;
  return decodeUtf8(bytes);
}

function decodeUtf8(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

function renderSection(path: string, text: string): string {
  const heading = path.replace(/\p{Cc}/gu, " ");
  return `# ${heading}\n\n${text.trimEnd()}\n\n`;
}

function byPath(a: RepoSection, b: RepoSection): number {
  if (a.path === b.path) return 0;
  return a.path < b.path ? -1 : 1;
}

function utf8Length(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}
