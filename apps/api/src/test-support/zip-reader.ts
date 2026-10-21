import { inflateRawSync } from "node:zlib";
import { crc32Update } from "../application/export/crc32.js";

/** One entry of an archive as a test reads it back: the name, the header facts and the verified, inflated bytes. */
export interface ZipEntryView {
  readonly name: string;
  readonly method: number;
  readonly flags: number;
  readonly crc: number;
  readonly size: number;
  readonly data: Uint8Array;
}

interface CentralRecord {
  readonly name: string;
  readonly flags: number;
  readonly method: number;
  readonly crc: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly localOffset: number;
  readonly next: number;
}

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const END_RECORD_BYTES = 22;
const MAX_COMMENT_BYTES = 0xffff;
const CENTRAL_FIXED_BYTES = 46;
const LOCAL_FIXED_BYTES = 30;
const METHOD_STORED = 0;
const METHOD_DEFLATE = 8;

/**
 * Reads an archive written by writeZip, as a test would: finds the end record, walks the central directory and checks
 * every entry's local header, name, size and CRC. Throws on anything malformed. Test helper only.
 */
export function readZip(bytes: Uint8Array): ZipEntryView[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = findEndRecord(view);
  const count = view.getUint16(end + 10, true);
  let cursor = view.getUint32(end + 16, true);
  const entries: ZipEntryView[] = [];
  for (let index = 0; index < count; index += 1) {
    const central = readCentral(bytes, view, cursor);
    entries.push(readLocal(bytes, view, central));
    cursor = central.next;
  }
  return entries;
}

/** Concatenates every chunk of a stream. Test helper for the download body and blob reads. */
export async function collectBytes(chunks: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  for await (const chunk of chunks) parts.push(chunk.slice());
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

/** Decodes an NDJSON entry into its records. Every non-empty line must be a JSON value. */
export function parseNdjson(data: Uint8Array): unknown[] {
  const text = new TextDecoder().decode(data);
  return text
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as unknown);
}

/** The first entry with this name. Throws when the archive does not hold it. */
export function entryNamed(entries: readonly ZipEntryView[], name: string): ZipEntryView {
  const entry = entries.find((candidate) => candidate.name === name);
  if (entry === undefined) throw new Error(`archive has no entry ${name}`);
  return entry;
}

function findEndRecord(view: DataView): number {
  const lowest = Math.max(0, view.byteLength - END_RECORD_BYTES - MAX_COMMENT_BYTES);
  for (let at = view.byteLength - END_RECORD_BYTES; at >= lowest; at -= 1) {
    if (view.getUint32(at, true) === SIG_END) return at;
  }
  throw new Error("archive has no end of central directory record");
}

function readCentral(bytes: Uint8Array, view: DataView, at: number): CentralRecord {
  expectSignature(view, at, SIG_CENTRAL, "central directory header");
  const nameLength = view.getUint16(at + 28, true);
  const extraLength = view.getUint16(at + 30, true);
  const commentLength = view.getUint16(at + 32, true);
  const nameStart = at + CENTRAL_FIXED_BYTES;
  return {
    name: decodeName(bytes, nameStart, nameStart + nameLength),
    flags: view.getUint16(at + 8, true),
    method: view.getUint16(at + 10, true),
    crc: view.getUint32(at + 16, true),
    compressedSize: view.getUint32(at + 20, true),
    size: view.getUint32(at + 24, true),
    localOffset: view.getUint32(at + 42, true),
    next: nameStart + nameLength + extraLength + commentLength,
  };
}

function readLocal(bytes: Uint8Array, view: DataView, central: CentralRecord): ZipEntryView {
  const at = central.localOffset;
  expectSignature(view, at, SIG_LOCAL, "local file header");
  const nameLength = view.getUint16(at + 26, true);
  const extraLength = view.getUint16(at + 28, true);
  const nameStart = at + LOCAL_FIXED_BYTES;
  if (decodeName(bytes, nameStart, nameStart + nameLength) !== central.name) {
    throw new Error(`local header name differs from the central directory for ${central.name}`);
  }
  const dataStart = nameStart + nameLength + extraLength;
  const packed = bytes.subarray(dataStart, dataStart + central.compressedSize);
  const data = inflate(packed, central.method);
  if (data.byteLength !== central.size) throw new Error(`size mismatch for ${central.name}`);
  if (crc32Update(0, data) !== central.crc) throw new Error(`crc mismatch for ${central.name}`);
  return {
    name: central.name,
    method: central.method,
    flags: central.flags,
    crc: central.crc,
    size: central.size,
    data,
  };
}

function inflate(packed: Uint8Array, method: number): Uint8Array {
  if (method === METHOD_STORED) return packed.slice();
  if (method === METHOD_DEFLATE) return new Uint8Array(inflateRawSync(packed));
  throw new Error(`unsupported compression method ${String(method)}`);
}

function decodeName(bytes: Uint8Array, start: number, end: number): string {
  return new TextDecoder().decode(bytes.subarray(start, end));
}

function expectSignature(view: DataView, at: number, signature: number, what: string): void {
  if (view.getUint32(at, true) !== signature) throw new Error(`no ${what} at offset ${String(at)}`);
}
