import type { ExportSection } from "../../ports/export.js";
import { validateEntryName } from "./zip-format.js";

export const MANIFEST_FILE = "manifest.json";

/**
 * The archive entry a section writes: `<name>.ndjson` for records, `<name>` exactly for a file. A file set writes one
 * entry per file, named `<name>-<key>`, so its manifest entry is the pattern `<name>-*`.
 */
export function sectionFileName(section: ExportSection): string {
  if (section.kind === "records") return `${section.name}.ndjson`;
  if (section.kind === "file") return section.name;
  return `${section.name}-*`;
}

/**
 * Checks the registered sections as a set. Entry names must be valid and unique, and none may be the manifest. A file
 * set's per-file names are checked by the ZIP writer as they are written. Sections are data, so adding one never changes
 * the job: the composition root passes the list in.
 */
export function createSectionRegistry(
  sections: readonly ExportSection[],
): readonly ExportSection[] {
  const files = new Set<string>([MANIFEST_FILE]);
  for (const section of sections) {
    if (section.kind === "files") {
      validateEntryName(section.name);
      continue;
    }
    const file = sectionFileName(section);
    validateEntryName(file);
    if (files.has(file))
      throw new Error(`export section "${section.name}" collides with another archive entry`);
    files.add(file);
  }
  return [...sections];
}
