import { boundedPng } from "./png.js";
import { PNG } from "pngjs";
import { decode } from "jpeg-js";
import { importSvg } from "@aporia/scene-stage";
import { ToolFailure } from "../tools/context.js";
import type { AssetRecord, AssetSource } from "./store.js";
interface ImageData {
  bytes: Buffer;
  width: number;
  height: number;
  parts: readonly string[];
}
export function validatedAsset(
  bytes: Buffer,
  mime: AssetRecord["mimeType"],
  source: AssetSource,
  at: string,
): Omit<AssetRecord, "hash"> {
  const image =
    mime === "image/svg+xml"
      ? svgAsset(bytes)
      : mime === "image/png"
        ? pngAsset(bytes)
        : jpegAsset(bytes);
  const { width, height, parts } = image;
  if (
    !(width > 0 && height > 0) ||
    width > 16384 ||
    height > 16384 ||
    width * height > 16 * 1024 * 1024
  )
    throw new ToolFailure("asset exceeds decoded pixel budget");
  if (mime !== "image/svg+xml") decodeRaster(bytes, mime);
  return {
    mimeType: mime,
    bytes: image.bytes.length,
    width,
    height,
    data: image.bytes.toString("base64"),
    parts,
    sources: [source],
    createdAt: at,
  };
}
function svgAsset(bytes: Buffer): ImageData {
  try {
    const g = importSvg(bytes.toString("utf8"));
    return { bytes: Buffer.from(g.svg, "utf8"), width: g.width, height: g.height, parts: g.parts };
  } catch (error) {
    throw new ToolFailure(`invalid SVG: ${String(error)}`);
  }
}
function pngAsset(bytes: Buffer): ImageData {
  if (
    bytes.length < 33 ||
    bytes.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a" ||
    bytes.subarray(12, 16).toString() !== "IHDR"
  )
    throw new ToolFailure("invalid PNG header");
  return { bytes, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), parts: [] };
}
function jpegAsset(bytes: Buffer): ImageData {
  const [width, height] = jpegSize(bytes);
  return { bytes, width, height, parts: [] };
}
function jpegSize(bytes: Buffer): [number, number] {
  if (bytes[0] !== 255 || bytes[1] !== 216) throw new ToolFailure("invalid JPEG header");
  let cursor = 2;
  while (cursor + 4 < bytes.length) {
    if (bytes[cursor++] !== 255) throw new ToolFailure("invalid JPEG marker");
    while (bytes[cursor] === 255) cursor++;
    const marker = bytes[cursor++];
    if (terminal(marker)) break;
    const size = bytes.readUInt16BE(cursor);
    if (size < 2 || cursor + size > bytes.length) throw new ToolFailure("invalid JPEG segment");
    if (isFrame(marker, size))
      return [bytes.readUInt16BE(cursor + 5), bytes.readUInt16BE(cursor + 3)];
    cursor += size;
  }
  throw new ToolFailure("JPEG has no supported size header");
}
function terminal(marker: number | undefined): boolean {
  return marker === undefined || marker === 217 || marker === 218;
}
function isFrame(marker: number | undefined, size: number): boolean {
  return (
    marker !== undefined &&
    [192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) &&
    size >= 8
  );
}

function decodeRaster(bytes: Buffer, mime: "image/png" | "image/jpeg"): void {
  try {
    if (mime === "image/png") {
      boundedPng(bytes);
      PNG.sync.read(bytes, { checkCRC: true });
    } else
      decode(bytes, {
        useTArray: true,
        maxResolutionInMP: 16,
        maxMemoryUsageInMB: 128,
        tolerantDecoding: false,
      });
  } catch (error) {
    throw new ToolFailure(`invalid raster image: ${String(error)}`);
  }
}
