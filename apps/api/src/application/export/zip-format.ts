/**
 * Byte layout of the ZIP records the writer emits (PKWARE APPNOTE, without zip64). Every entry is deflated with
 * general-purpose flags 0x0808: bit 3 (sizes and CRC follow the data in a descriptor) and bit 11 (UTF-8 names).
 */

export type ZipErrorCode = "invalid-name" | "duplicate-name" | "entry-limit" | "size-limit";

export class ZipError extends Error {
  readonly code: ZipErrorCode;

  constructor(code: ZipErrorCode, message: string) {
    super(message);
    this.name = "ZipError";
    this.code = code;
  }
}

/** Largest value a 32-bit ZIP field can carry. Anything bigger would need zip64, which the writer does not emit. */
export const ZIP32_LIMIT = 0xffffffff;
/** The end record stores the entry count in 16 bits. */
export const ZIP_MAX_ENTRIES = 0xffff;

const METHOD_DEFLATE = 8;
const VERSION = 20;
const FLAGS = 0x0808;
const SIG_LOCAL = 0x04034b50;
const SIG_DESCRIPTOR = 0x08074b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;

const NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/u;

/** Entry names are plain ASCII file names: no path separators, no traversal, no leading dot. */
export function validateEntryName(name: string): void {
  if (!NAME_PATTERN.test(name) || name.includes("..")) {
    throw new ZipError("invalid-name", "entry name is not allowed");
  }
}

export interface DosStamp {
  readonly time: number;
  readonly date: number;
}

const FIRST_STAMP: DosStamp = { time: 0, date: (1 << 5) | 1 };

/** MS-DOS date and time in UTC. Years the format cannot store (before 1980, after 2107) map to 1980-01-01 00:00:00. */
export function dosStamp(value: Date): DosStamp {
  const year = value.getUTCFullYear();
  if (year < 1980 || year > 2107) return FIRST_STAMP;
  const time =
    (value.getUTCHours() << 11) | (value.getUTCMinutes() << 5) | (value.getUTCSeconds() >> 1);
  const date = ((year - 1980) << 9) | ((value.getUTCMonth() + 1) << 5) | value.getUTCDate();
  return { time, date };
}

/** Local file header. CRC and sizes are zero here; the data descriptor carries them after the data. */
export function localHeader(name: Uint8Array, stamp: DosStamp): Uint8Array {
  const bytes = new Uint8Array(30 + name.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, SIG_LOCAL, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, FLAGS, true);
  view.setUint16(8, METHOD_DEFLATE, true);
  view.setUint16(10, stamp.time, true);
  view.setUint16(12, stamp.date, true);
  view.setUint16(26, name.byteLength, true);
  bytes.set(name, 30);
  return bytes;
}

export function dataDescriptor(crc: number, compressedSize: number, size: number): Uint8Array {
  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, SIG_DESCRIPTOR, true);
  view.setUint32(4, crc, true);
  view.setUint32(8, compressedSize, true);
  view.setUint32(12, size, true);
  return bytes;
}

export interface CentralEntry {
  readonly name: Uint8Array;
  readonly stamp: DosStamp;
  readonly crc: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly offset: number;
}

export function centralHeader(entry: CentralEntry): Uint8Array {
  const bytes = new Uint8Array(46 + entry.name.byteLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, SIG_CENTRAL, true);
  view.setUint16(4, VERSION, true);
  view.setUint16(6, VERSION, true);
  view.setUint16(8, FLAGS, true);
  view.setUint16(10, METHOD_DEFLATE, true);
  view.setUint16(12, entry.stamp.time, true);
  view.setUint16(14, entry.stamp.date, true);
  view.setUint32(16, entry.crc, true);
  view.setUint32(20, entry.compressedSize, true);
  view.setUint32(24, entry.size, true);
  view.setUint16(28, entry.name.byteLength, true);
  view.setUint32(42, entry.offset, true);
  bytes.set(entry.name, 46);
  return bytes;
}

export function endOfCentralDirectory(count: number, size: number, offset: number): Uint8Array {
  const bytes = new Uint8Array(22);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, SIG_END, true);
  view.setUint16(8, count, true);
  view.setUint16(10, count, true);
  view.setUint32(12, size, true);
  view.setUint32(16, offset, true);
  return bytes;
}
