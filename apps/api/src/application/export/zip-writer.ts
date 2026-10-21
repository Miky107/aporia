import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createDeflateRaw } from "node:zlib";
import { crc32Update } from "./crc32.js";
import {
  type CentralEntry,
  ZIP32_LIMIT,
  ZIP_MAX_ENTRIES,
  ZipError,
  centralHeader,
  dataDescriptor,
  dosStamp,
  endOfCentralDirectory,
  localHeader,
  validateEntryName,
} from "./zip-format.js";

export interface ZipEntry {
  readonly name: string;
  readonly modified: Date;
  readonly content: AsyncIterable<Uint8Array>;
}

export interface ZipLimits {
  readonly maxEntries: number;
  readonly maxUncompressedBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 10_000,
  maxUncompressedBytes: 1024 ** 3,
};

interface WriteState {
  offset: number;
  uncompressed: number;
  readonly central: CentralEntry[];
  readonly names: Set<string>;
}

interface WriteContext {
  readonly signal: AbortSignal;
  readonly maxEntries: number;
  readonly maxBytes: number;
  readonly state: WriteState;
}

interface Tally {
  crc: number;
  size: number;
  compressed: number;
}

/**
 * Streams a ZIP archive: local header, deflateRaw data followed by a data descriptor (general-purpose flags 0x0808),
 * then the central directory. Only one chunk per stage is held in memory. No zip64 record is written, so the limits
 * keep the archive under 4 GiB and 65535 entries; names are validated and must be unique.
 */
export async function* writeZip(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
  signal: AbortSignal,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): AsyncGenerator<Uint8Array> {
  const ctx: WriteContext = {
    signal,
    maxEntries: Math.min(limits.maxEntries, ZIP_MAX_ENTRIES),
    maxBytes: Math.min(limits.maxUncompressedBytes, ZIP32_LIMIT),
    state: { offset: 0, uncompressed: 0, central: [], names: new Set() },
  };
  let count = 0;
  for await (const entry of entries) {
    count += 1;
    if (count > ctx.maxEntries) throw new ZipError("entry-limit", "archive has too many entries");
    validateEntryName(entry.name);
    if (ctx.state.names.has(entry.name))
      throw new ZipError("duplicate-name", "archive entry names must be unique");
    ctx.state.names.add(entry.name);
    yield* writeEntry(entry, ctx);
  }
  yield* writeCentralDirectory(ctx.state);
}

async function* writeEntry(entry: ZipEntry, ctx: WriteContext): AsyncGenerator<Uint8Array> {
  const name = new TextEncoder().encode(entry.name);
  const stamp = dosStamp(entry.modified);
  const offset = ctx.state.offset;
  const tally: Tally = { crc: 0, size: 0, compressed: 0 };
  yield emit(ctx.state, localHeader(name, stamp));
  yield* deflateEntry(entry.content, ctx, tally);
  yield emit(ctx.state, dataDescriptor(tally.crc, tally.compressed, tally.size));
  ctx.state.central.push({
    name,
    stamp,
    crc: tally.crc,
    compressedSize: tally.compressed,
    size: tally.size,
    offset,
  });
}

/** Feeds the content through a tap (CRC, size, limits, abort) into deflateRaw and yields the compressed output. */
async function* deflateEntry(
  content: AsyncIterable<Uint8Array>,
  ctx: WriteContext,
  tally: Tally,
): AsyncGenerator<Uint8Array> {
  const deflate = createDeflateRaw();
  const compressed: AsyncIterable<Uint8Array> = deflate;
  const running = pipeline(Readable.from(tapInput(content, ctx, tally)), deflate);
  running.catch(() => undefined);
  try {
    for await (const chunk of compressed) {
      tally.compressed += chunk.byteLength;
      yield emit(ctx.state, chunk);
    }
    await running;
  } finally {
    deflate.destroy();
  }
}

async function* tapInput(
  content: AsyncIterable<Uint8Array>,
  ctx: WriteContext,
  tally: Tally,
): AsyncGenerator<Uint8Array> {
  for await (const chunk of content) {
    ctx.signal.throwIfAborted();
    ctx.state.uncompressed += chunk.byteLength;
    if (ctx.state.uncompressed > ctx.maxBytes)
      throw new ZipError("size-limit", "archive exceeds the size limit");
    tally.size += chunk.byteLength;
    tally.crc = crc32Update(tally.crc, chunk);
    yield chunk;
  }
}

function* writeCentralDirectory(state: WriteState): Generator<Uint8Array> {
  const start = state.offset;
  for (const entry of state.central) yield emit(state, centralHeader(entry));
  yield emit(state, endOfCentralDirectory(state.central.length, state.offset - start, start));
}

function emit(state: WriteState, chunk: Uint8Array): Uint8Array {
  state.offset += chunk.byteLength;
  if (state.offset > ZIP32_LIMIT)
    throw new ZipError("size-limit", "archive exceeds the 4 GiB ZIP32 limit");
  return chunk;
}
