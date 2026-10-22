import { mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readJson, writeAtomic } from "./atomic.js";

const folder = () => mkdtemp(join(tmpdir(), "aporia-atomic-"));

describe("writeAtomic", () => {
  it("creates missing parent folders and writes the text", async () => {
    const path = join(await folder(), "a", "b", "file.json");
    await writeAtomic(path, '{"ok":true}\n');
    expect(await readFile(path, "utf8")).toBe('{"ok":true}\n');
  });

  it("replaces an existing file and leaves no temporary sibling behind", async () => {
    const dir = await folder();
    const path = join(dir, "project.json");
    await writeFile(path, "old", "utf8");
    await writeAtomic(path, "new");
    expect(await readFile(path, "utf8")).toBe("new");
    expect((await readdir(dir)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });
});

describe("readJson", () => {
  it("parses an existing file", async () => {
    const path = join(await folder(), "v.json");
    await writeAtomic(path, '{"n":1}');
    expect(await readJson(path)).toEqual({ n: 1 });
  });

  it("returns undefined when the file does not exist", async () => {
    expect(await readJson(join(await folder(), "missing.json"))).toBeUndefined();
  });

  it("propagates errors other than a missing file", async () => {
    const dir = await folder();
    await expect(readJson(dir)).rejects.toMatchObject({ code: "EISDIR" });
  });
});
