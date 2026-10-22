import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../../renderers.js";
import { createSceneInstance } from "../../scene/instance.js";
import { toSvgString } from "../../vdom/index.js";

type Json = Record<string, unknown>;

const scene = (k: number, ...marks: Json[]): Json => ({
  version: "2",
  model: {
    kind: "dataset",
    data: { x: [0], y: [0] },
    params: { k: { init: k, range: [0, 5] } },
    checks: [],
  },
  primitives: [
    { type: "axes", id: "ax", x: { range: [0, 4] }, y: { range: [0, 4] } },
    ...marks.map((m) => ({ on: "ax", ...m })),
  ],
});

const svgOf = (spec: Json): string =>
  toSvgString(createSceneInstance(spec, { width: 480, height: 260 }).tree);
const groupOf = (svg: string, type: string): string =>
  new RegExp(`<g [^>]*data-primitive="${type}"[^]*?(?=<g [^>]*data-primitive|</svg>)`).exec(
    svg,
  )?.[0] ?? "";
const rule = { when: "$k > 2", then: "tension", else: "muted" };

beforeAll(async () => {
  await loadAllRenderers();
});

describe("tone by value on chart marks", () => {
  it("switches a point's and a segment's tone with the param", () => {
    const marks = [
      { type: "point", id: "p", at: { x: 1, y: 1 }, toneWhen: rule },
      { type: "segment", id: "s", from: { x: 0, y: 0 }, to: { x: 2, y: 2 }, toneWhen: rule },
    ];
    const high = svgOf(scene(4, ...marks));
    const low = svgOf(scene(1, ...marks));
    for (const type of ["point", "segment"]) {
      expect(groupOf(high, type)).toContain("--scene-tension");
      expect(groupOf(low, type)).toContain("--scene-muted");
    }
  });

  it("tones each bar row by its own rule, keeping fixed tones elsewhere", () => {
    const bars = {
      type: "bar",
      id: "b",
      x: "c",
      y: "n",
      data: [
        { c: "a", n: 1, toneWhen: { when: "$k > 2", then: "tension" } },
        { c: "b", n: 2, tone: "accent" },
      ],
    };
    const fills = (k: number): string[] =>
      [
        ...groupOf(svgOf(scene(k, bars)), "bar").matchAll(/<rect [^>]*fill="var\(--scene-(\w+)/g),
      ].map((m) => m[1] ?? "");
    expect(fills(4)).toEqual(["tension", "accent"]);
    expect(fills(1)).toEqual(["ink", "accent"]);
  });

  it("tones each scatter row by its own rule", () => {
    const dots = {
      type: "scatter",
      id: "sc",
      tone: "ink",
      points: [
        { x: 1, y: 1, toneWhen: { when: "$k > 2", then: "tension", else: "muted" } },
        { x: 2, y: 2 },
      ],
    };
    const fills = (k: number): string[] =>
      [
        ...groupOf(svgOf(scene(k, dots)), "scatter").matchAll(
          /<circle [^>]*fill="var\(--scene-(\w+)/g,
        ),
      ].map((m) => m[1] ?? "");
    expect(fills(4)).toEqual(["tension", "ink"]);
    expect(fills(1)).toEqual(["muted", "ink"]);
  });
});
