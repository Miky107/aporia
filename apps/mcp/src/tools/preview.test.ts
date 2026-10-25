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
const stageDraft = {
  primitives: [
    {
      type: "stage",
      id: "scene",
      composition: { nodes: [{ id: "point", kind: "circle", x: 0, y: 50, radius: 10 }] },
    },
  ],
  presentation: {
    initial: "left",
    states: {
      left: { objects: { "scene.point": { x: 0 } } },
      right: { objects: { "scene.point": { x: 120 } } },
    },
    transitions: [
      {
        from: "left",
        to: "right",
        clips: {
          kind: "tween",
          target: "scene.point",
          property: "x",
          from: 0,
          to: 120,
          duration: 500,
        },
      },
    ],
  },
};
it("samples native stage states and intermediate frames through the shared kernel", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng").mockResolvedValue(new Uint8Array([1, 2]));
  const result = await invoke(previewTool(deps), {
    spec: stageDraft,
    revealed: true,
    transition: { from: "left", to: "right", progress: 0.5 },
  });
  expect(result.isError).not.toBe(true);
  expect(rasterize.mock.calls[0]?.[0]).toContain("matrix(1 0 0 1 60 50)");
  expect(result.structuredContent?.configuration).toMatchObject({
    transition: { from: "left", to: "right", progress: 0.5 },
  });
  await invoke(previewTool(deps), { spec: stageDraft, revealed: true, presentation: "right" });
  expect(rasterize.mock.calls[1]?.[0]).toContain("matrix(1 0 0 1 120 50)");
  expect(
    (await invoke(previewTool(deps), { spec: stageDraft, presentation: "missing" })).isError,
  ).toBe(true);
});
it("requires actual browser inspection for WebGL inside a native composition", async () => {
  const result = await invoke(previewTool(deps), {
    spec: {
      primitives: [
        {
          type: "stage",
          id: "scene",
          composition: {
            nodes: [
              { id: "space", kind: "space3d", scene: { objects: [{ id: "box", shape: "box" }] } },
            ],
          },
        },
      ],
    },
  });
  expect(result.isError).toBe(true);
  const first = result.content[0];
  if (first?.type !== "text") throw new Error("missing refusal");
  expect(first.text).toContain("host-browser");
});
it("samples a native viewport camera without replaying earlier states", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng").mockResolvedValue(new Uint8Array([1, 2]));
  const spec = {
    primitives: [
      {
        type: "stage",
        id: "scene",
        composition: {
          viewports: [{ id: "main", box: [0, 0, 600, 360] }],
          nodes: [{ id: "point", kind: "circle", radius: 10 }],
        },
      },
    ],
    presentation: {
      initial: "a",
      states: {
        a: { stageCameras: { "scene.main": { center: [0, 0], scale: 1 } } },
        b: { stageCameras: { "scene.main": { center: [50, 0], scale: 2 } } },
      },
    },
  };
  const result = await invoke(previewTool(deps), { spec, presentation: "b", revealed: true });
  expect(result.isError).not.toBe(true);
  expect(rasterize.mock.calls[0]?.[0]).toContain("matrix(2 0 0 2 200 180)");
  const middle = await invoke(previewTool(deps), {
    spec,
    transition: { from: "a", to: "b", progress: 0.5 },
    revealed: true,
  });
  expect(middle.isError).not.toBe(true);
  const matrix = /data-stage-body="true" transform="matrix\(([^)]*)\)"/
    .exec(String(rasterize.mock.calls[1]?.[0]))?.[1]
    ?.split(" ")
    .map(Number);
  expect(matrix?.[0]).toBeCloseTo(Math.SQRT2);
  expect(matrix?.[4]).toBeCloseTo(300 - 25 * Math.SQRT2);
  expect(matrix?.[5]).toBe(180);
});

it("expands the actual preview canvas for tall native compositions", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng").mockResolvedValue(new Uint8Array([1, 2]));
  const result = await invoke(previewTool(deps), {
    width: 390,
    height: 260,
    spec: {
      primitives: [
        {
          type: "stage",
          id: "s",
          composition: { nodes: [{ id: "p", kind: "circle", y: 500, radius: 20 }] },
        },
      ],
    },
  });
  expect(result.isError).not.toBe(true);
  expect(rasterize.mock.calls[0]?.[0]).toMatch(/height="(?:5[3-9]\d|[6-9]\d\d)"/);
});
it("samples transitions at the destination parameters used by the live figure", async () => {
  const rasterize = vi.spyOn(pngPreview, "previewPng").mockResolvedValue(new Uint8Array([1, 2]));
  const result = await invoke(previewTool(deps), {
    revealed: true,
    transition: { from: "a", to: "b", progress: 0.5 },
    spec: {
      model: {
        kind: "custom",
        params: { p: { init: 1, range: [1, 3] } },
        checks: [{ invariant: "1 == 1" }],
      },
      primitives: [
        {
          id: "s",
          type: "stage",
          composition: {
            nodes: [
              { id: "value", kind: "number", value: "$p" },
              { id: "box", kind: "rect", width: "$p * 30", height: 40, y: 60 },
            ],
          },
        },
      ],
      presentation: {
        initial: "a",
        states: { a: { params: { p: 1 } }, b: { params: { p: 2 } } },
        transitions: [{ from: "a", to: "b", clips: { kind: "pause", duration: 1000 } }],
      },
    },
  });
  expect(result.isError).not.toBe(true);
  const svg = rasterize.mock.calls[0]?.[0];
  expect(svg).toContain(">2</text>");
  expect(svg).not.toContain(">1</text>");
});
