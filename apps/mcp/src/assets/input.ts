import { open, realpath } from "node:fs/promises";
import { constants } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ToolFailure } from "../tools/context.js";
import { ASSET_LIMITS } from "./store.js";
/** Files must be inside explicitly configured local asset directories. */
export async function assetBytes(
  input: { data?: string | undefined; path?: string | undefined },
  roots: readonly string[],
): Promise<Buffer> {
  if ((input.data === undefined) === (input.path === undefined))
    throw new ToolFailure("pass exactly one of base64 data or an accessible file path");
  if (input.data !== undefined) {
    return decode(input.data);
  }
  if (!isAbsolute(String(input.path))) throw new ToolFailure("asset file path must be absolute");
  const file = await realpath(String(input.path)).catch(() => {
    throw new ToolFailure("asset file is unavailable");
  });
  const allowed = await Promise.all(
    roots
      .filter((r) => r.startsWith("file:"))
      .map(async (uri) => realpath(fileURLToPath(uri)).catch(() => undefined)),
  );
  if (!allowed.some((root) => root !== undefined && within(root, file)))
    throw new ToolFailure(
      "asset file is outside the configured accessible roots; supply base64 bytes instead",
    );
  const handle = await open(
    file,
    constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW,
  ).catch(() => {
    throw new ToolFailure("asset file is unavailable");
  });
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw new ToolFailure("asset path must be a regular file");
    checkSize(stat.size);
    const buffer = await readBounded(handle, stat.size);
    const after = await handle.stat();
    if (after.size !== stat.size || after.mtimeMs !== stat.mtimeMs)
      throw new ToolFailure("asset changed while reading");
    return buffer;
  } finally {
    await handle.close();
  }
}
function decode(data: string): Buffer {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data) || data.length % 4 !== 0)
    throw new ToolFailure("asset data must be canonical base64");
  const bytes = Buffer.from(data, "base64");
  checkSize(bytes.length);
  if (bytes.toString("base64") !== data)
    throw new ToolFailure("asset data must be canonical base64");
  return bytes;
}
async function readBounded(handle: FileHandle, size: number): Promise<Buffer> {
  const buffer = Buffer.alloc(size + 1);
  let offset = 0;
  while (offset < buffer.length) {
    const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset, offset);
    if (!bytesRead) break;
    offset += bytesRead;
  }
  if (offset !== size) throw new ToolFailure("asset changed while reading");
  return buffer.subarray(0, size);
}
function checkSize(length: number): void {
  if (!length || length > ASSET_LIMITS.bytes)
    throw new ToolFailure("asset must contain 1 byte to 4 MiB");
}
function within(root: string, file: string): boolean {
  const path = relative(root, file);
  return path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}
