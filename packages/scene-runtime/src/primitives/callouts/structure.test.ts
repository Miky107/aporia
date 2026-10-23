import { describe, expect, it } from "vitest";
import { renderScene } from "../../render.js";
import { displayProblems } from "../../scene/display.js";
import { toSvgString } from "../../vdom/index.js";

type Rec = Record<string, unknown>;

/** A generic document pipeline with long callouts anchored to its stages. */
const PIPELINE_NODES = [
  ["input", "Source document"],
  ["parse", "Parse structure"],
  ["validate", "Validate fields"],
  ["normalize", "Normalize values"],
  ["index", "Build index"],
  ["output", "Search results"],
] as const;

const SUBS = [
  "The parser turns the source document into a structured collection of fields.",
  "Validation checks required fields before the document moves to normalization.",
  "Normalization converts equivalent values to a consistent representation.",
  "Indexing connects normalized fields to entries that the search can retrieve.",
  "The search chooses matching entries and puts the relevant results in order.",
  "The output presents the results while preserving links to the source document.",
];

const graph: Rec = {
  type: "graph-nodes",
  id: "pipeline",
  layout: "layered",
  step: "$step",
  nodes: PIPELINE_NODES.map(([id, label], stage) => ({ id, label, stage })),
  edges: PIPELINE_NODES.slice(1).map(([id], k) => ({
    from: PIPELINE_NODES[k]?.[0],
    to: id,
    label: "transform",
    stage: k + 1,
  })),
};

const notes = (targets: readonly string[]): Rec => ({
  type: "callouts",
  id: "notes",
  items: targets.map((target, k) => ({
    n: k + 1,
    target,
    label: target.split(".")[1] ?? target,
    sub: SUBS[k],
    reveal: true,
  })),
});

const spec = (...primitives: Rec[]): Rec => ({
  version: "2",
  model: {
    kind: "custom",
    domain: [0, 1],
    params: { step: { init: 0, range: [0, 5], step: 1 } },
    checks: [],
  },
  primitives,
  interaction: [{ kind: "stepper", label: "Stage", sets: "step" }],
});

const FOUR = ["pipeline.parse", "pipeline.validate", "pipeline.normalize", "pipeline.index"];
const SIX = PIPELINE_NODES.map(([id]) => `pipeline.${id}`);

/** Right edge and middle height of a node's box, read from the svg. */
function nodeRight(svg: string, id: string): number[] {
  const rect = new RegExp(
    `data-key="node:${id}"[^>]*><rect x="([-\\d.]+)" y="([-\\d.]+)" width="([-\\d.]+)" height="([-\\d.]+)"`,
  ).exec(svg);
  const [x, y, w, h] = (rect?.slice(1) ?? []).map(Number);
  return [(x ?? 0) + (w ?? 0), (y ?? 0) + (h ?? 0) / 2];
}

/** Where the leader of callout `n` ends. */
function leaderEnd(svg: string, n: number): number[] {
  const group = new RegExp(`<g data-key="notes-callout-${String(n)}"[^]*?</g>`).exec(svg)?.[0];
  const points = /<polyline points="([^"]+)"/.exec(group ?? "")?.[1]?.split(" ") ?? [];
  return (points.at(-1) ?? "").split(",").map(Number);
}

describe("callouts at a wide or whole graph", () => {
  it("puts the callouts in a band under a wide graph that runs left to right, leaders rising to the nodes", () => {
    const result = renderScene(spec(graph, notes(FOUR)), {
      width: 900,
      height: 480,
      params: { step: 2 },
    });
    const svg = toSvgString(result.tree);
    expect(result.degradation.rung).toBe("none");
    const bottoms = PIPELINE_NODES.map(([id]) => {
      const rect = new RegExp(
        `data-key="node:${id}"[^>]*><rect x="([-\\d.]+)" y="([-\\d.]+)" width="([-\\d.]+)" height="([-\\d.]+)"`,
      ).exec(svg);
      const [x, y, w, h] = (rect?.slice(1) ?? []).map(Number);
      return { x: (x ?? 0) + (w ?? 0) / 2, y: (y ?? 0) + (h ?? 0) };
    });
    FOUR.forEach((target, k) => {
      const node = PIPELINE_NODES.findIndex(([id]) => id === target.split(".")[1]);
      expect(leaderEnd(svg, k + 1)).toEqual([bottoms[node]?.x, bottoms[node]?.y]);
    });
    expect(displayProblems(spec(graph, notes(FOUR)), { width: 900, height: 480 })).toEqual([]);
  });

  it("aims a callout at the whole graph to the node its label names", () => {
    const whole = notes(["pipeline", "pipeline"]);
    const items = (whole["items"] as Rec[]).map((it, k) => ({
      ...it,
      label: ["Parse structure", "Normalize values"][k],
    }));
    const svg = toSvgString(
      renderScene(spec(graph, { ...whole, items }), { width: 640, height: 560 }).tree,
    );
    expect(leaderEnd(svg, 1)).toEqual(nodeRight(svg, "parse"));
    expect(leaderEnd(svg, 2)).toEqual(nodeRight(svg, "normalize"));
  });
});

describe("callouts into a graph", () => {
  it("ends each leader at the right edge of the graph node it names", () => {
    const result = renderScene(spec(graph, notes(FOUR)), {
      width: 640,
      height: 560,
      params: { step: 2 },
    });
    const svg = toSvgString(result.tree);
    expect(result.degradation.rung).toBe("none");
    expect(result.derived["notes"]).toEqual({ count: 4, placed: 4 });
    FOUR.forEach((target, k) => {
      expect(leaderEnd(svg, k + 1)).toEqual(nodeRight(svg, target.split(".")[1] ?? ""));
    });
  });

  it("keeps the graph clear of the column its callouts take", () => {
    const svg = toSvgString(
      renderScene(spec(graph, notes(FOUR)), { width: 640, height: 560 }).tree,
    );
    const badges = [...svg.matchAll(/<circle cx="([-\d.]+)" cy="[-\d.]+" r="9"/g)].map((m) =>
      Number(m[1]),
    );
    const rights = PIPELINE_NODES.map(([id]) => nodeRight(svg, id)[0] ?? 0);
    expect(Math.min(...badges)).toBeGreaterThan(Math.max(...rights));
  });

  it.each([
    [390, 359],
    [640, 400],
    [640, 461],
    [900, 540],
  ])("shows 4 and 6 node callouts with long subs at %ix%i", (width, height) => {
    expect(displayProblems(spec(graph, notes(FOUR)), { width, height })).toEqual([]);
    expect(displayProblems(spec(graph, notes(SIX)), { width, height })).toEqual([]);
  });

  it("lands on an edge named `<from>-<to>`, and dims a node whose stage has not come", () => {
    const at = (step: number): string =>
      toSvgString(
        renderScene(spec(graph, notes(["pipeline.parse-validate", "pipeline.output"])), {
          width: 640,
          height: 560,
          params: { step },
        }).tree,
      );
    const [x1, y1] = nodeRight(at(0), "parse");
    const [, y2] = nodeRight(at(0), "validate");
    const [ex, ey] = leaderEnd(at(0), 1);
    expect(ex).toBeLessThan(x1 ?? 0);
    expect(ey).toBeGreaterThan(y1 ?? 0);
    expect(ey).toBeLessThan(y2 ?? 0);
    const badge = (svg: string): string =>
      /data-callout="2"[^]*?<circle cx="[-\d.]+" cy="[-\d.]+" r="9" fill="([^"]+)"/.exec(
        svg,
      )?.[1] ?? "";
    expect(badge(at(0))).toContain("text-muted");
    expect(badge(at(5))).not.toContain("text-muted");
  });
});

const PIECES: readonly [string, Rec[], string][] = [
  [
    "tree",
    [
      {
        type: "tree",
        id: "t",
        nodes: [
          { id: "root", label: "Root" },
          { id: "kid", label: "Kid", parent: "root" },
        ],
      },
    ],
    "t.kid",
  ],
  [
    "state-machine",
    [
      {
        type: "state-machine",
        id: "t",
        states: [
          { id: "q0", label: "Start" },
          { id: "q1", label: "End", accepting: true },
        ],
        transitions: [{ from: "q0", to: "q1", on: "a" }],
      },
    ],
    "t.q1",
  ],
  [
    "timeline",
    [
      {
        type: "timeline",
        id: "t",
        events: [
          { id: "e1", at: "1", label: "One" },
          { id: "e2", at: "2", label: "Two" },
        ],
      },
    ],
    "t.e2",
  ],
  [
    "argument-map",
    [
      {
        type: "argument-map",
        id: "t",
        claim: { id: "c", text: "Claim" },
        grounds: [{ id: "g", text: "Ground" }],
      },
    ],
    "t.g",
  ],
  [
    "parts-map",
    [
      {
        type: "parts-map",
        id: "t",
        regions: [
          {
            id: "a",
            label: "Left",
            points: [
              [5, 5],
              [45, 5],
              [45, 95],
              [5, 95],
            ],
          },
          { id: "b", label: "Right", kind: "ellipse", center: [75, 50], radii: [20, 30] },
        ],
      },
    ],
    "t.b",
  ],
  [
    "annotated-text",
    [
      { type: "text-frame", id: "tf", text: "The quick brown fox jumps over the lazy dog." },
      {
        type: "annotated-text",
        id: "t",
        on: "tf",
        spans: [{ id: "s1", start: 4, end: 9, role: "subject" }],
      },
    ],
    "t.s1",
  ],
];

describe("callouts into other structures", () => {
  it.each(PIECES)("places a leader on a %s piece", (_type, primitives, target) => {
    const result = renderScene(spec(...primitives, notes([target])), { width: 640, height: 400 });
    expect(result.derived["notes"]).toEqual({ count: 1, placed: 1 });
    expect(leaderEnd(toSvgString(result.tree), 1)).toHaveLength(2);
  });

  it("does not place a piece that is not drawn, and keeps the whole primitive as a free badge", () => {
    const tree = {
      type: "tree",
      id: "t",
      collapsedBelow: 1,
      nodes: [
        { id: "root", label: "Root" },
        { id: "kid", label: "Kid", parent: "root" },
        { id: "leaf", label: "Leaf", parent: "kid" },
      ],
    };
    const result = renderScene(spec(tree, notes(["t.leaf", "t"])), { width: 640, height: 400 });
    expect(result.derived["notes"]).toEqual({ count: 2, placed: 1 });
  });
});
