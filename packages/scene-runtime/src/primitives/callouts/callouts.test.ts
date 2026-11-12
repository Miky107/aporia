import { describe, expect, it } from "vitest";
import { renderScene, type RenderOptions } from "../../render.js";
import { sineSpec, withPrimitives } from "../../test-fixtures.js";
import { toSvgString } from "../../vdom/index.js";
import { HINGE, hingeScene } from "../illustration/hinge.harness.js";

const NOTES = {
  type: "callouts",
  id: "notes",
  items: [
    { n: 1, target: "hinge.frame", label: "Frame" },
    { n: 2, target: "hinge.handle", label: "Handle", sub: "pull here" },
    {
      n: 3,
      target: "hinge.closer",
      label: "Closer",
      state: "$angle > 60 ? 'stretched' : 'relaxed'",
      reveal: true,
    },
  ],
};

const SEARCH = [
  "def search(xs, x):",
  "    lo, hi = 0, len(xs) - 1",
  "    while lo <= hi:",
  "        mid = (lo + hi) // 2",
  "    return lo",
];

const paint = (
  primitives: Record<string, unknown>[],
  angle: number,
  options: RenderOptions = {},
) => {
  const result = renderScene(hingeScene(...primitives), {
    width: 480,
    height: 300,
    ...options,
    params: { angle },
  });
  return { result, svg: toSvgString(result.tree) };
};

/** The group of callout `n` of `notes`, as svg. */
const calloutOf = (svg: string, n: number): string =>
  new RegExp(`<g data-key="notes-callout-${String(n)}"[^]*?</g>`).exec(svg)?.[0] ?? "";

/** Where the leader of a callout ends, and where its badge sits. */
function geometryOf(group: string): { end: number[]; badge: number[] } {
  const points = /<polyline points="([^"]+)"/.exec(group)?.[1]?.split(" ") ?? [];
  const end = (points.at(-1) ?? "").split(",").map(Number);
  const badge = [...group.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="9"/g)].flatMap((m) => [
    Number(m[1]),
    Number(m[2]),
  ]);
  return { end, badge };
}

describe("callouts on an illustration", () => {
  it("numbers the parts of an illustration in columns on both sides, with leaders to them", () => {
    const { result, svg } = paint([HINGE, NOTES], 0);
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["notes"]).toEqual({ count: 3, placed: 3 });
    expect(result.a11yText).toContain("3 numbered callouts");
    const frame = geometryOf(calloutOf(svg, 1));
    const handle = geometryOf(calloutOf(svg, 2));
    expect(frame.badge[0]).toBeLessThan(frame.end[0] ?? 0);
    expect(handle.badge[0]).toBeGreaterThan(handle.end[0] ?? Infinity);
    expect(calloutOf(svg, 2)).toContain(">pull here<");
    expect(svg.indexOf('data-primitive="callouts"')).toBeGreaterThan(
      svg.indexOf('data-primitive="illustration"'),
    );
  });

  it("follows a part as it turns, while the columns stay where they were", () => {
    const at0 = geometryOf(calloutOf(paint([HINGE, NOTES], 0).svg, 2));
    const at60 = geometryOf(calloutOf(paint([HINGE, NOTES], 60).svg, 2));
    expect(at60.end[1]).toBeLessThan((at0.end[1] ?? 0) - 20);
    expect(at60.badge[0]).toBe(at0.badge[0]);
  });

  it("keeps a revealed state out until the answer, then lists it as a readout", () => {
    const open = calloutOf(paint([HINGE, NOTES], 70).svg, 3);
    expect(open).toContain(">Closer<");
    expect(open).not.toContain("data-readout");
    const answered = calloutOf(paint([HINGE, NOTES], 70, { revealed: ["answer"] }).svg, 3);
    expect(answered).toContain('data-readout="Closer: stretched"');
    expect(calloutOf(paint([HINGE, NOTES], 10, { revealed: ["answer"] }).svg, 3)).toContain(
      "Closer: relaxed",
    );
  });
});

describe("callouts on code blocks and table rows", () => {
  it("points at code lines and spans from a column the block keeps free on its right", () => {
    const block = {
      type: "code",
      id: "bs",
      lang: "python",
      text: SEARCH.join("\n"),
      spans: [{ id: "middle", line: 4, from: 8, to: 28 }],
    };
    const notes = {
      type: "callouts",
      id: "notes",
      items: [
        { n: 1, target: "bs.L3", label: "While a range is left" },
        { n: 2, target: "bs.middle", label: "Midpoint" },
      ],
    };
    const { result, svg } = paint([block, notes], 0);
    expect(result.derived["notes"]).toEqual({ count: 2, placed: 2 });
    const line = geometryOf(calloutOf(svg, 1));
    const span = geometryOf(calloutOf(svg, 2));
    expect(line.end[0]).toBeLessThan(line.badge[0] ?? 0);
    expect(span.end[1]).toBeGreaterThan(line.end[1] ?? Infinity);
    const alone = toSvgString(
      renderScene(hingeScene(block), { width: 480, height: 300, params: { angle: 0 } }).tree,
    );
    expect(svg).not.toBe(alone);
  });

  it("points at table rows by their id", () => {
    const table = {
      type: "table",
      id: "t",
      columns: [{ key: "a", label: "A" }],
      rows: [
        { _id: "r1", a: 1 },
        { _id: "r2", a: 2 },
      ],
    };
    const notes = {
      type: "callouts",
      id: "notes",
      items: [{ n: 1, target: "t.r2", label: "Second row" }],
    };
    const { result, svg } = paint([table, notes], 0);
    expect(result.derived["notes"]).toEqual({ count: 1, placed: 1 });
    const { end, badge } = geometryOf(calloutOf(svg, 1));
    expect(end[0]).toBeLessThan(badge[0] ?? 0);
  });
});

describe("callouts on hosted engines", () => {
  it("draws free badges for objects a host draws and refuses targets it cannot find", () => {
    const space = {
      type: "space3d",
      id: "s3",
      objects: [{ id: "tibia", shape: "box", size: [1, 1, 1] }],
    };
    const notes = (target: string): Record<string, unknown> => ({
      type: "callouts",
      id: "notes",
      items: [{ n: 1, target, label: "Tibia" }],
    });
    const { result, svg } = paint([space, HINGE, notes("s3.tibia")], 0);
    expect(result.degradation.rung).toBe("none");
    expect(calloutOf(svg, 1)).not.toContain("<polyline");
    const slot = result.externals.find((s) => s.id === "s3");
    expect(slot?.box.width).toBeLessThan(480);
    for (const lost of ["hinge.nothing", "elsewhere", "s3.ghost"]) {
      expect(paint([space, HINGE, notes(lost)], 0).result.degradation.rung).not.toBe("none");
    }
  });

  it("names a sandbox whole, as core does: its code declares no pieces to point at", () => {
    const sim = {
      type: "sandbox",
      id: "sim",
      code: "export default function setup(ctx) { ctx.root.textContent = 'hi'; }",
      fallback: "A pendulum swings.",
    };
    const notes = (target: string) => ({
      type: "callouts",
      id: "notes",
      items: [{ n: 1, target, label: "Pendulum" }],
    });
    const whole = paint([sim, HINGE, notes("sim")], 0);
    expect(whole.result.degradation.rung).toBe("none");
    expect(whole.result.derived["notes"]).toEqual({ count: 1, placed: 1 });
    expect(calloutOf(whole.svg, 1)).toContain("Pendulum");
    expect(paint([sim, HINGE, notes("sim.canvas")], 0).result.degradation.rung).not.toBe("none");
  });
});

/** The plot rectangle a frame clips its marks to: left, top, right and bottom. */
function plotOf(svg: string): number[] {
  const rect =
    /<clipPath id="aporia-plot"><rect x="([-\d.]+)" y="([-\d.]+)" width="([-\d.]+)" height="([-\d.]+)"/.exec(
      svg,
    );
  const [x, y, w, h] = (rect?.slice(1) ?? []).map(Number);
  return [
    x ?? Number.NaN,
    y ?? Number.NaN,
    (x ?? 0) + (w ?? Number.NaN),
    (y ?? 0) + (h ?? Number.NaN),
  ];
}

describe("callouts on a plot", () => {
  const notes = {
    type: "callouts",
    id: "notes",
    items: [
      { n: 1, target: "ax", label: "Angle in radians" },
      { n: 2, target: "f", label: "One full turn of the sine" },
    ],
  };
  const size = { width: 640, height: 400, params: { x0: 1 } };

  it("narrows the plot before plotting, so badges and text sit in a column right of it", () => {
    const bare = plotOf(toSvgString(renderScene(sineSpec(), size).tree));
    const result = renderScene(withPrimitives(sineSpec(), notes), size);
    const svg = toSvgString(result.tree);
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["notes"]).toEqual({ count: 2, placed: 2 });
    const [, , right = Number.NaN] = plotOf(svg);
    expect(right).toBeLessThan(bare[2] ?? 0);
    const badges = [1, 2].map((n) => {
      const group = calloutOf(svg, n);
      expect(group).not.toContain("<polyline");
      const xs = [...group.matchAll(/<text x="([-\d.]+)"/g)].map((m) => Number(m[1]));
      const { badge } = geometryOf(group);
      expect((badge[0] ?? 0) - 9).toBeGreaterThan(right);
      for (const x of xs) expect(x).toBeGreaterThan(right);
      return badge[1] ?? 0;
    });
    expect(Math.abs((badges[0] ?? 0) - (badges[1] ?? 0))).toBeGreaterThanOrEqual(18);
  });
});

describe("callouts on a bar row", () => {
  const bars = {
    type: "bar",
    id: "b",
    on: "ax",
    data: [
      { label: "a", n: 1 },
      { label: "b", n: 0.5 },
    ],
    x: "label",
    y: "n",
  };
  it("leads to the tip of the named row, and counts it as placed", () => {
    const notes = {
      type: "callouts",
      id: "notes",
      items: [{ n: 1, target: "b.b", label: "Second" }],
    };
    const result = renderScene(withPrimitives(sineSpec(), bars, notes), {
      width: 640,
      height: 400,
      params: { x0: 1 },
    });
    expect(result.derived["notes"]).toEqual({ count: 1, placed: 1 });
    expect(toSvgString(result.tree)).toContain("<polyline");
  });
});
