import { describe, expect, it } from "vitest";
import type { ExportFile, ExportSection } from "../../ports/export.js";
import { ZipError } from "./zip-format.js";
import { MANIFEST_FILE, createSectionRegistry, sectionFileName } from "./section-registry.js";

const EMPTY: AsyncIterable<unknown> = {
  [Symbol.asyncIterator]: () => ({
    next: () => Promise.resolve({ done: true as const, value: undefined }),
  }),
};
const NO_BYTES: AsyncIterable<Uint8Array> = {
  [Symbol.asyncIterator]: () => ({
    next: () => Promise.resolve({ done: true as const, value: undefined }),
  }),
};

function records(name: string): ExportSection {
  return { kind: "records", name, coverage: "complete", records: () => EMPTY };
}

function file(name: string): ExportSection {
  return { kind: "file", name, coverage: "complete", bytes: () => NO_BYTES };
}

const NO_FILES: AsyncIterable<ExportFile> = {
  [Symbol.asyncIterator]: () => ({
    next: () => Promise.resolve({ done: true as const, value: undefined }),
  }),
};

function fileSet(name: string): ExportSection {
  return { kind: "files", name, coverage: "partial", files: () => NO_FILES };
}

describe("section registry", () => {
  it("names records with an .ndjson suffix, files exactly, and a file set with a per-file pattern", () => {
    expect(sectionFileName(records("threads"))).toBe("threads.ndjson");
    expect(sectionFileName(file("attachment.bin"))).toBe("attachment.bin");
    expect(sectionFileName(fileSet("materials-original"))).toBe("materials-original-*");
  });

  it("accepts a file set beside a records section of the same name, since its entries are per file", () => {
    expect(() => createSectionRegistry([records("originals"), fileSet("originals")])).not.toThrow();
  });

  it("refuses a file set whose name is not a plain file name", () => {
    expect(() => createSectionRegistry([fileSet("../escape")])).toThrow(ZipError);
    expect(() => createSectionRegistry([fileSet("nested/originals")])).toThrow(ZipError);
  });

  it("keeps the registered sections in order", () => {
    const sections = [records("account"), file("attachment.bin"), records("threads")];
    expect(createSectionRegistry(sections)).toEqual(sections);
  });

  it("accepts an empty registry, which still leaves the manifest to the job", () => {
    expect(createSectionRegistry([])).toEqual([]);
  });

  it("refuses a file section that would overwrite the manifest", () => {
    expect(() => createSectionRegistry([file(MANIFEST_FILE)])).toThrow(/collides/u);
  });

  it("accepts a records section named manifest, because its entry is manifest.ndjson", () => {
    expect(() => createSectionRegistry([records("manifest")])).not.toThrow();
    expect(() => createSectionRegistry([file("manifest.ndjson"), records("manifest")])).toThrow(
      /collides/u,
    );
  });

  it("refuses two sections whose entries share a name, including a records and a file section", () => {
    expect(() => createSectionRegistry([records("notes"), records("notes")])).toThrow(/collides/u);
    expect(() => createSectionRegistry([records("notes"), file("notes.ndjson")])).toThrow(
      /collides/u,
    );
  });

  it("refuses a section whose entry name is not a plain file name", () => {
    expect(() => createSectionRegistry([records("../escape")])).toThrow(ZipError);
    expect(() => createSectionRegistry([file("nested/file.bin")])).toThrow(ZipError);
  });
});
