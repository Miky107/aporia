import { describe, expect, it } from "vitest";
import { fallbackFor } from "../degrade/index.js";
import { contextFor } from "../primitives/text-structure.harness.js";
import { renderScene } from "../render.js";
import { loadedRenderers } from "../renderers.js";
import { toSvgString } from "../vdom/index.js";
import { createSceneInstance } from "./index.js";

const CODE = "export default function setup(ctx) { ctx.setReadout('x', ctx.params.force); }";

/** A 3D space and a sandbox side by side; the arrow's tip follows `$force`. */
const scene = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  version: "2",
  model: {
    kind: "custom",
    params: { force: { init: 2, range: [0, 10], step: 1 } },
    derived: { double: "2 * $force" },
    checks: [{ invariant: "$force >= 0" }],
  },
  layout: {
    regions: [
      { id: "space", primitives: ["s3"] },
      { id: "code", primitives: ["sim"] },
    ],
    arrange: "row",
  },
  primitives: [
    {
      type: "space3d",
      id: "s3",
      objects: [
        { id: "f", shape: "arrow", from: [0, 0, 0], to: ["$force", 0, 0] },
        { id: "g", shape: "group", children: [{ id: "b", shape: "box", size: [1, 1, 1] }] },
      ],
    },
    {
      type: "sandbox",
      id: "sim",
      code: CODE,
      fallback: "A number grows.",
      readouts: [{ key: "x", label: "x" }],
      ...extra,
    },
  ],
});

describe("external slots", () => {
  it("reserves one placeholder per external primitive, sized to its layout region", () => {
    const instance = createSceneInstance(scene(), { width: 640, height: 320 });
    const [space, code] = instance.externals;
    expect(instance.externals.map((s) => [s.id, s.type])).toEqual([
      ["s3", "space3d"],
      ["sim", "sandbox"],
    ]);
    expect(code?.box.x).toBeGreaterThan(space?.box.x ?? 0);
    const svg = toSvgString(instance.tree);
    expect(svg).toContain('data-external="s3"');
    expect(svg).toContain('data-external="sim"');
    expect(svg).toContain(`width="${String(space?.box.width)}"`);
    expect(instance.a11yText).toContain("3D space with 3 objects");
    expect(instance.a11yText).toContain("Programmed figure with 1 readouts");
  });

  it("hands every slot the params and the model's derived numbers, refreshed after setParams", () => {
    const instance = createSceneInstance(scene(), { width: 640, height: 320 });
    expect(instance.externals[0]?.scope).toEqual({ double: 4, force: 2 });
    instance.setParams({ force: 3 });
    const [space, code] = instance.externals;
    expect(space?.scope).toEqual({ double: 6, force: 3 });
    expect(code?.scope).toEqual({ double: 6, force: 3 });
    const arrow = (space?.props["objects"] as { to: unknown[] }[])[0];
    expect(arrow?.to).toEqual([3, 0, 0]);
  });

  it("keeps a withheld primitive out of the slots until its stage is revealed", () => {
    const instance = createSceneInstance(scene({ revealAfter: "prediction" }), {
      width: 640,
      height: 320,
    });
    expect(instance.externals.map((s) => s.id)).toEqual(["s3"]);
    instance.reveal(["prediction"]);
    expect(instance.externals.map((s) => s.id)).toEqual(["s3", "sim"]);
  });

  it("are part of a one-shot render, and a scene without externals has none", () => {
    expect(renderScene(scene(), { width: 640, height: 320 }).externals).toHaveLength(2);
    const plain = scene();
    plain["primitives"] = [{ type: "text-frame", id: "t", text: "Only text." }];
    plain["layout"] = undefined;
    expect(renderScene(plain).externals).toEqual([]);
  });
});

it("preserves stage gesture and formula identities while refreshing its scope", () => {
  const composition = {
    nodes: [
      { id: "dot", kind: "circle", x: "$force", drag: { x: "force" } },
      { id: "formula", kind: "math", tex: "{{term}}+1", parts: { term: "$force" } },
      {
        id: "world",
        kind: "space3d",
        scene: { objects: [{ id: "piece", shape: "sphere", position: ["$force", 0, 0] }] },
      },
    ],
  };
  const spec = {
    ...scene(),
    layout: undefined,
    primitives: [{ type: "stage", id: "stage", composition }],
  };
  const instance = createSceneInstance(spec, { width: 390, height: 260 });
  expect(instance.externals[0]?.props["composition"]).toEqual(composition);
  instance.setParams({ force: 7 });
  expect(instance.externals[0]?.props["composition"]).toEqual(composition);
  expect(instance.externals[0]?.scope).toEqual({ force: 7, double: 14 });
  expect(composition.nodes[0]?.x).toBe("$force");
});

describe("external fallbacks", () => {
  const ctx = contextFor([], 640, 320);
  const space = (scene()["primitives"] as Record<string, unknown>[])[0] ?? {};

  it("turns a 3D space into a table of its objects, group children included", () => {
    const fallback = fallbackFor(space, ctx, loadedRenderers());
    expect(fallback?.to).toBe("table");
    expect(fallback?.props["rows"]).toEqual([
      { id: "f", object: "f", shape: "arrow" },
      { id: "g", object: "g", shape: "group" },
      { id: "b", object: "b", shape: "box" },
    ]);
    expect(fallback?.props["columns"]).toEqual([
      { key: "object", label: "Object" },
      { key: "shape", label: "Shape" },
    ]);
  });

  it("turns a sandbox into its fallback sentence, else its caption, else the catalog line", () => {
    const text = (props: Record<string, unknown>): unknown =>
      fallbackFor({ type: "sandbox", id: "sim", code: CODE, ...props }, ctx, loadedRenderers())
        ?.props["text"];
    expect(text({ fallback: "A number grows." })).toBe("A number grows.");
    expect(text({ fallback: { version: "2" }, caption: "Growth." })).toBe("Growth.");
    expect(text({})).toBe("This figure is not available right now.");
  });

  it("turns code into plain text without its language", () => {
    const fallback = fallbackFor(
      { type: "code", id: "c", lang: "go", text: "x := 1" },
      ctx,
      loadedRenderers(),
    );
    expect(fallback?.props).toEqual({ type: "text-frame", id: "c", text: "x := 1" });
  });
});
