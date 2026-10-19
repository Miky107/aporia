import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTRACTS_DIR } from "../../paths";
import { loadPrimitiveCatalog, propFindingsOf, toObjectSchema } from "./catalog";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "catalog-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("toObjectSchema", () => {
  it("wraps shorthand props as an object schema", () => {
    expect(toObjectSchema({ n: { type: "integer" } })).toEqual({
      type: "object",
      properties: { n: { type: "integer" } },
    });
  });
});

describe("propFindingsOf", () => {
  it("reports prop keys that are not JSON Schema keywords", () => {
    expect(propFindingsOf("grid.yaml", { cellLabel: { type: "string", "j)": null } })).toEqual([
      'grid.yaml: prop cellLabel has unknown keyword "j)"',
    ]);
  });

  it("accepts the contract description annotation and known keywords", () => {
    expect(propFindingsOf("f.yaml", { a: { type: "string", description: "ok", enum: ["x"] } })).toEqual([]);
  });

  it("ignores props that are not maps", () => {
    expect(propFindingsOf("f.yaml", { a: "string" })).toEqual([]);
  });
});

describe("loadPrimitiveCatalog", () => {
  it("loads every primitive in the real contracts with its examples", async () => {
    const catalog = await loadPrimitiveCatalog(join(CONTRACTS_DIR, "schemas"));
    expect(catalog.length).toBeGreaterThan(0);
    for (const def of catalog) {
      expect(def.type).not.toBe("");
      expect(def.examples.length).toBeGreaterThan(0);
    }
  });

  it("skips files whose name starts with an underscore", async () => {
    await mkdir(join(dir, "primitives"));
    await writeFile(join(dir, "primitives", "_catalog.yaml"), "type: rules\n");
    await writeFile(join(dir, "primitives", "tile.yaml"), "type: tile\nprops: {}\nexamples: []\n");
    const catalog = await loadPrimitiveCatalog(dir);
    expect(catalog.map((def) => def.type)).toEqual(["tile"]);
  });

  it("returns an empty catalog when the primitives folder is missing", async () => {
    expect(await loadPrimitiveCatalog(dir)).toEqual([]);
  });
});
