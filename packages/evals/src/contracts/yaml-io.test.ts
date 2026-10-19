import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { isYamlName, listYamlFiles, readYamlAs } from "./yaml-io";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "yaml-io-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("readYamlAs", () => {
  it("parses and validates a YAML file", async () => {
    const file = join(dir, "a.yaml");
    await writeFile(file, "name: x\ncount: 2\n");
    await expect(readYamlAs(file, z.object({ name: z.string(), count: z.number() }))).resolves.toEqual({
      name: "x",
      count: 2,
    });
  });

  it("names the file and the failing field when validation fails", async () => {
    const file = join(dir, "bad.yaml");
    await writeFile(file, "count: two\n");
    await expect(readYamlAs(file, z.object({ count: z.number() }))).rejects.toThrow(/bad\.yaml: count/);
  });
});

describe("listYamlFiles", () => {
  it("lists YAML files sorted and skips other files", async () => {
    await writeFile(join(dir, "b.yml"), "");
    await writeFile(join(dir, "a.yaml"), "");
    await writeFile(join(dir, "notes.md"), "");
    expect(await listYamlFiles(dir)).toEqual([join(dir, "a.yaml"), join(dir, "b.yml")]);
  });

  it("returns an empty list for a missing folder", async () => {
    expect(await listYamlFiles(join(dir, "missing"))).toEqual([]);
  });

  it("rethrows errors other than a missing folder", async () => {
    const file = join(dir, "plain.yaml");
    await writeFile(file, "");
    await expect(listYamlFiles(file)).rejects.toThrow();
  });
});

describe("isYamlName", () => {
  it("matches .yaml and .yml only", async () => {
    await mkdir(join(dir, "sub"));
    expect(isYamlName("x.yaml")).toBe(true);
    expect(isYamlName("x.yml")).toBe(true);
    expect(isYamlName("x.json")).toBe(false);
  });
});
