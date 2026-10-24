import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as pngPreview from "../preview/png.js";
import { createFsStore } from "../adapters/fs-store.js";
import { createPlaybooks } from "../guide/playbooks.js";
import { loadLibrary } from "../scenes/library.js";
import { invoke, type ToolDeps } from "./context.js";
import { previewTool } from "./preview.js";

const root = fileURLToPath(new URL("../..", import.meta.url));
let home: string;
let deps: ToolDeps;
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "aporia-preview-"));
  deps = {
    home,
    store: createFsStore(home),
    clock: { now: () => new Date() },
    playbooks: createPlaybooks(root),
    library: loadLibrary(root),
  };
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(home, { recursive: true, force: true });
});

describe("draft preview", () => {
  it.each(["es-CO", "en"])("renders the view's own table text in English in %s", async (locale) => {
    const rasterize = vi.spyOn(pngPreview, "previewPng");
    const result = await invoke(previewTool(deps), {
      locale,
      revealed: true,
      spec: {
        primitives: [
          {
            type: "table",
            id: "values",
            columns: [{ key: "value", label: "V" }],
            rows: [{ value: 4.5, _prov: "computed" }],
          },
        ],
      },
    });
    expect(result.isError).not.toBe(true);
    const svg = rasterize.mock.calls[0]?.[0];
    expect(svg).toContain(">Origin</text>");
    expect(svg).toContain("computed");
  });
  it.each(["light", "dark"] as const)(
    "returns a %s PNG without widget metadata or a project",
    async (theme) => {
      const result = await invoke(previewTool(deps), {
        scene: "riemann-left",
        revealed: true,
        theme,
      });
      expect(result.isError).not.toBe(true);
      expect(result._meta).toBeUndefined();
      const image = result.content.find((p) => p.type === "image");
      expect(image?.type).toBe("image");
      if (image?.type !== "image") throw new Error("missing PNG");
      const png = Buffer.from(image.data, "base64");
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(png.readUInt32BE(16)).toBe(640);
      expect(png.readUInt32BE(20)).toBe(400);
      expect(await deps.store.slugs()).toEqual([]);
    },
  );
  it("refuses invalid input before trying to publish it", async () => {
    const result = await invoke(previewTool(deps), { spec: { primitives: [] } });
    expect(result.isError).toBe(true);
    expect(result._meta).toBeUndefined();
  });
  it("requires exactly one source", async () => {
    expect((await invoke(previewTool(deps), {})).isError).toBe(true);
    expect((await invoke(previewTool(deps), { scene: "riemann-left", spec: {} })).isError).toBe(
      true,
    );
  });
});

it("renders numeric grid expressions after rejecting unsupported coordinate aliases", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng");
  const grid = { type: "grid", id: "matrix", rows: 2, cols: 2, cellLabel: "row == col ? 2 : 0" };
  const rejected = await invoke(previewTool(deps), { spec: { primitives: [grid] } });
  expect(rejected.isError).toBe(true);
  const result = await invoke(previewTool(deps), {
    locale: "es-CO",
    spec: {
      primitives: [{ ...grid, cellLabel: "i == j ? (i == 0 ? 2 : 5) : 0", cellFill: "i == 0" }],
    },
  });
  expect(result.isError).not.toBe(true);
  const svg = rasterize.mock.calls.at(-1)?.[0];
  expect(svg).toContain(">2</text>");
  expect(svg).toContain(">5</text>");
  expect(svg?.match(/>0<\/text>/g)).toHaveLength(2);
  expect(await deps.store.slugs()).toEqual([]);
});

it("can identify a draft for separate browser review without claiming pixels were rendered", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng");
  const result = await invoke(previewTool(deps), {
    scene: "riemann-left",
    locale: "en",
    render: false,
  });
  expect(result.isError).not.toBe(true);
  expect(result.structuredContent).toMatchObject({
    rendered: false,
  });
  expect(/^[a-f0-9]{64}$/.test(String(result.structuredContent?.draftHash))).toBe(true);
  expect(result.content.some((p) => p.type === "image")).toBe(false);
  expect(rasterize).not.toHaveBeenCalled();
  expect(await deps.store.slugs()).toEqual([]);
});

it("previews question-free values without inventing a prediction gate", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng");
  const result = await invoke(previewTool(deps), {
    spec: {
      primitives: [
        {
          type: "table",
          id: "values",
          columns: [{ key: "value", label: "V" }],
          rows: [{ value: 4.5 }],
        },
      ],
    },
  });
  expect(result.isError).not.toBe(true);
  expect(rasterize.mock.calls[0]?.[0]).toContain(">4.5</text>");
  expect(
    result.content.some((p) => p.type === "text" && p.text.includes("Composition check:")),
  ).toBe(true);
});

it("keeps agreed prediction answers withheld in the initial preview", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng");
  const result = await invoke(previewTool(deps), { scene: "riemann-left" });
  expect(result.isError).not.toBe(true);
  expect(rasterize.mock.calls[0]?.[0]).not.toContain('data-primitive="label-readout"');
});
