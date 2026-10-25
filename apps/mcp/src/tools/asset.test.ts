import { mkdtemp, rm, writeFile, mkdir, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { invoke, type ToolDeps } from "./context.js";
import { beginTool } from "./begin.js";
import { assetTool } from "./asset.js";
import { showTool } from "./show.js";
import { updateTool } from "./update.js";
import { previewTool } from "./preview.js";
import { sceneAssets, loadAsset, assetHash, assetUri } from "../assets/store.js";
import { assetBytes } from "../assets/input.js";
import { validatedAsset } from "../assets/validate.js";
import { argsSummary } from "../log/summary.js";
let home: string, deps: ToolDeps, project: string;
const root = fileURLToPath(new URL("../..", import.meta.url));
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><path id="shape" d="M10 10L110 10L60 70Z" fill="#168094"/></svg>';
const source = { title: "Geometric reference", license: "CC0" };
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-assets-"));
  deps = {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date("2026-10-24T00:00:00Z") },
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
  };
  const begun = await invoke(beginTool(deps), {
    goal: "Inspect geometric relations",
    locale: "en",
  });
  project = String(begun.structuredContent?.project);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(home, { recursive: true, force: true });
});
it("deduplicates sourced content and preserves resources of older figure versions", async () => {
  const input = {
      project,
      mimeType: "image/svg+xml",
      data: Buffer.from(svg).toString("base64"),
      source,
    },
    first = await invoke(assetTool(deps), input),
    ref = String(first.structuredContent?.ref);
  expect(first.isError).not.toBe(true);
  expect(first.structuredContent?.parts).toContain("shape");
  const again = await invoke(assetTool(deps), { ...input, source: { title: "Second source" } });
  expect(again.structuredContent?.deduplicated).toBe(true);
  expect(again.structuredContent?.provenance).toHaveLength(2);
  const spec = {
    primitives: [
      {
        type: "stage",
        id: "s",
        composition: {
          nodes: [
            {
              id: "shape",
              kind: "svg",
              asset: ref,
              assetParts: ["shape"],
              width: 240,
              height: 160,
            },
          ],
        },
      },
    ],
  };
  const shown = await invoke(showTool(deps), { project, spec });
  expect(shown.isError, JSON.stringify(shown.content)).not.toBe(true);
  expect((await invoke(previewTool(deps), { project, spec, revealed: true })).isError).not.toBe(
    true,
  );
  expect(
    (
      await invoke(updateTool(deps), {
        project,
        figure: 1,
        patch: {
          primitives: [
            { type: "stage", id: "s", composition: { nodes: [{ id: "p", kind: "circle" }] } },
          ],
        },
      })
    ).isError,
  ).not.toBe(true);
  expect(await loadAsset(home, project, ref)).toMatchObject({ width: 120, height: 80 });
  expect((await sceneAssets(home, project, spec))[ref]).toContain("data:image/svg+xml;base64,");
  expect((await deps.store.load(project))?.assets).toHaveLength(1);
  expect((await deps.store.loadFigure(project, 1, 1))?.spec).toHaveProperty("primitives");
});
it("reads only files inside explicit roots and rejects symlink escapes", async () => {
  const dir = join(home, "allowed");
  await mkdir(dir);
  const file = join(dir, "figure.svg");
  await writeFile(file, svg);
  expect((await assetBytes({ path: file }, [pathToFileURL(dir).href])).toString()).toBe(svg);
  await expect(assetBytes({ path: file }, [])).rejects.toThrow("accessible roots");
  const outside = join(home, "outside.svg");
  await writeFile(outside, svg);
  await symlink(outside, join(dir, "escape.svg"));
  await expect(
    assetBytes({ path: join(dir, "escape.svg") }, [pathToFileURL(dir).href]),
  ).rejects.toThrow("accessible roots");
  await expect(assetBytes({ path: dir }, [pathToFileURL(dir).href])).rejects.toThrow(
    "regular file",
  );
  await expect(assetBytes({ path: join(dir, "missing") }, [])).rejects.toThrow("unavailable");
  const viaTool = await invoke(
    assetTool({ ...deps, assetRoots: () => Promise.resolve([pathToFileURL(dir).href]) }),
    { project, path: file, mimeType: "image/svg+xml", source },
  );
  expect(viaTool.isError).not.toBe(true);
});
it.skipIf(process.platform === "win32")(
  "rejects a named pipe without waiting for a writer",
  async () => {
    const fifo = join(home, "pipe");
    await promisify(execFile)("mkfifo", [fifo]);
    await expect(assetBytes({ path: fifo }, [pathToFileURL(home).href])).rejects.toThrow(
      "regular file",
    );
  },
  1000,
);
it("refuses malformed, active, missing and oversized resources without showing a figure", async () => {
  for (const text of [
    "<svg><script>bad()</script></svg>",
    '<svg><image href="https://example.org/x"/></svg>',
    "<!DOCTYPE svg><svg/>",
    '<svg viewBox="0 0 1 1"><g id="x"><use href="#x"/></g></svg>',
  ])
    expect(
      (
        await invoke(assetTool(deps), {
          project,
          mimeType: "image/svg+xml",
          data: Buffer.from(text).toString("base64"),
          source,
        })
      ).isError,
    ).toBe(true);
  for (const input of [
    {},
    { data: "?" },
    { data: "YQ" },
    { data: Buffer.alloc(4 * 1024 * 1024 + 1).toString("base64") },
  ])
    await expect(assetBytes(input, [])).rejects.toThrow();
  const spec = {
    primitives: [
      {
        type: "stage",
        id: "s",
        composition: { nodes: [{ id: "p", kind: "image", asset: `sha256:${"a".repeat(64)}` }] },
      },
    ],
  };
  expect((await invoke(showTool(deps), { project, spec })).isError).toBe(true);
  expect((await invoke(previewTool(deps), { spec })).isError).toBe(true);
  expect(() => assetHash("../escape")).toThrow();
  expect(() => assetUri("../project", "a".repeat(64))).toThrow();
  expect(argsSummary({ data: "private bytes", path: "/private/file", source })).not.toContain(
    "private",
  );
});
it("checks raster dimensions and rejects decoded pixel explosions", () => {
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4AWNoWHDgPwAGZALgWXzEigAAAABJRU5ErkJggg==",
    "base64",
  );
  expect(validatedAsset(png, "image/png", source, "now")).toMatchObject({ width: 1, height: 1 });
  const broken = Buffer.from(png);
  broken[29] = Number(broken[29]) ^ 1;
  expect(() => validatedAsset(broken, "image/png", source, "now")).toThrow("invalid raster");
  png.writeUInt32BE(65535, 16);
  expect(() => validatedAsset(png, "image/png", source, "now")).toThrow("pixel budget");
  expect(() => validatedAsset(Buffer.from("bad"), "image/jpeg", source, "now")).toThrow();
  const jpg = Buffer.from(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSgBBwcHCggKEwoKEygaFhooKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKP/AABEIAAEAAQMBEQACEQEDEQH/xAGiAAABBQEBAQEBAQAAAAAAAAAAAQIDBAUGBwgJCgsQAAIBAwMCBAMFBQQEAAABfQECAwAEEQUSITFBBhNRYQcicRQygZGhCCNCscEVUtHwJDNicoIJChYXGBkaJSYnKCkqNDU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6g4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2drh4uPk5ebn6Onq8fLz9PX29/j5+gEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoLEQACAQIEBAMEBwUEBAABAncAAQIDEQQFITEGEkFRB2FxEyIygQgUQpGhscEJIzNS8BVictEKFiQ04SXxFxgZGiYnKCkqNTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqCg4SFhoeIiYqSk5SVlpeYmZqio6Slpqeoqaqys7S1tre4ubrCw8TFxsfIycrS09TV1tfY2dri4+Tl5ufo6ery8/T19vf4+fr/2gAMAwEAAhEDEQA/AOjr2DyT/9k=",
    "base64",
  );
  expect(validatedAsset(jpg, "image/jpeg", source, "now")).toMatchObject({ width: 1, height: 1 });
});
