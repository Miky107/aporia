import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { GatewayError } from "../errors";

/** Upper bound for a single fs/read_text_file response. */
export const MAX_READ_BYTES = 1024 * 1024;

const DENIED_MESSAGE = "Path is not readable: not found or outside the granted folders";

/** True when `candidate` equals `root` or sits beneath it. Both must already be real paths. */
export function isInside(candidate: string, root: string): boolean {
  const rel = relative(root, candidate);
  if (rel === "") return true;
  return !isAbsolute(rel) && rel !== ".." && !rel.startsWith(`..${sep}`);
}

/**
 * Resolves `candidate` through symlinks and returns the real path only when it
 * lies inside one of `roots`. Missing paths and out-of-scope paths both yield
 * `undefined`, so callers cannot probe for files outside the grant.
 */
export async function realpathWithin(
  candidate: string,
  roots: readonly string[],
): Promise<string | undefined> {
  if (!isAbsolute(candidate)) return undefined;
  const real = await realpath(resolve(candidate)).catch(() => undefined);
  if (real === undefined) return undefined;
  return roots.some((root) => isInside(real, root)) ? real : undefined;
}

/** Canonicalises a granted folder. Relative paths, missing paths and files are rejected. */
export async function prepareFolder(folder: string): Promise<string> {
  if (!isAbsolute(folder)) {
    throw new GatewayError("invalid_request", "Granted folder must be an absolute path");
  }
  const real = await realpath(folder).catch(() => {
    throw new GatewayError("invalid_request", `Granted folder does not exist: ${folder}`);
  });
  const info = await stat(real);
  if (!info.isDirectory()) {
    throw new GatewayError("invalid_request", `Granted folder is not a directory: ${folder}`);
  }
  return real;
}

export async function prepareReadRoots(folders: readonly string[]): Promise<string[]> {
  return Promise.all(folders.map((folder) => prepareFolder(folder)));
}

/** Returns the real path of a file the agent may read, or throws a non-revealing error. */
export async function resolveReadablePath(
  requested: string,
  roots: readonly string[],
): Promise<string> {
  const real = await realpathWithin(requested, roots);
  if (real === undefined) throw new GatewayError("invalid_request", DENIED_MESSAGE);
  const info = await stat(real);
  if (!info.isFile()) throw new GatewayError("invalid_request", "Path is not a regular file");
  if (info.size > MAX_READ_BYTES) {
    throw new GatewayError(
      "invalid_request",
      `File exceeds the ${String(MAX_READ_BYTES)} byte read limit`,
    );
  }
  return real;
}
