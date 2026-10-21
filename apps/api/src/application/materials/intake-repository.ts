import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { tooLarge } from "./intake-refusals.js";
import { GIT_MAX_BUNDLE_BYTES, GIT_MAX_FILE_BYTES, GIT_MAX_FILES } from "./limits.js";
import { sniffMaterial } from "./sniff.js";

interface RepoSection {
  readonly path: string;
  readonly section: string;
}

interface Collector {
  readonly sections: RepoSection[];
  bytes: number;
}

/**
 * Renders a clone as one markdown document, with a `# <path>` heading per file in path order (ADR-042 section 5). Symlinks,
 * the .git directory, binary files, PDFs and files over the per-file cap are skipped. Too many files or bytes is a refusal,
 * never a silent truncation.
 */
export async function collectRepository(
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
