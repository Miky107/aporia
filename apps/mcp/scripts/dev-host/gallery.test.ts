import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { caseOf, Galleries, galleryOf, GALLERY_PREFIX, GALLERY_PROJECT } from "./gallery.js";

const SPEC = { primitives: [{ type: "graph-nodes", id: "g", nodes: [{ id: "a" }], edges: [] }] };

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), "gallery-"));
  writeFileSync(join(dir, "b-bare.json"), JSON.stringify(SPEC));
  writeFileSync(join(dir, "a-titled.json"), JSON.stringify({ title: "Titled", spec: SPEC }));
  writeFileSync(join(dir, "c-broken.json"), "{ not json");
  writeFileSync(join(dir, "notes.txt"), "ignored");
  return dir;
}

describe("caseOf", () => {
  it("reads {title, spec} files and bare specs", () => {
    expect(caseOf("x", { title: "T", spec: SPEC })).toEqual({ title: "T", spec: SPEC });
    expect(caseOf("x", SPEC)).toEqual({ title: "x", spec: SPEC });
  });
});

describe("galleryOf", () => {
  it("numbers the JSON cases in name order and skips what does not parse", () => {
    const g = galleryOf(folder());
    expect(g.entries.map((e) => [e.figure, e.title])).toEqual([
      [1, "Titled"],
      [2, "b-bare"],
    ]);
    expect(g.entries.every((e) => e.project === GALLERY_PROJECT)).toBe(true);
    expect(Object.keys(g.fixtures)).toEqual([
      `${GALLERY_PREFIX}a-titled`,
      `${GALLERY_PREFIX}b-bare`,
    ]);
    expect(g.fixtures[`${GALLERY_PREFIX}b-bare`]?.figure).toBe(2);
  });
});

describe("Galleries", () => {
  it("keeps the last opened gallery and nothing before one", () => {
    const all = new Galleries();
    expect(all.entries).toEqual([]);
    expect(all.open(undefined)).toBeUndefined();
    const dir = folder();
    expect(all.open(dir)?.entries).toHaveLength(2);
    expect(all.open("")?.dir).toBe(all.open(dir)?.dir);
    expect(Object.keys(all.fixtures)).toHaveLength(2);
  });
});
