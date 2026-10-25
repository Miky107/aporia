import { inflateSync } from "node:zlib";
/** Bound inflation before a codec allocates pixels, including interlaced inputs. */
export function boundedPng(bytes: Buffer): void {
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20),
    idat: Buffer[] = [];
  let offset = 8,
    header = false,
    ended = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset),
      type = bytes.subarray(offset + 4, offset + 8).toString("ascii"),
      end = offset + 12 + length;
    if (end > bytes.length) throw new Error("truncated PNG chunk");
    if (type === "IHDR") {
      pngHeader(offset, length, header);
      header = true;
    }
    if (type === "IDAT") idat.push(bytes.subarray(offset + 8, offset + 8 + length));
    offset = end;
    if (type === "IEND") {
      ended = length === 0 && offset === bytes.length;
      break;
    }
  }
  if (!header || !ended || !idat.length) throw new Error("incomplete PNG structure");
  const maxOutputLength = Math.min(128 * 1024 * 1024, width * height * 8 + height * 7 + 128);
  inflateSync(Buffer.concat(idat), { maxOutputLength });
}

function pngHeader(offset: number, length: number, seen: boolean): void {
  if (seen || length !== 13 || offset !== 8) throw new Error("invalid PNG header sequence");
}
