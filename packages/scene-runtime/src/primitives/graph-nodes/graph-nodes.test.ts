import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { RenderError, type Props } from "../../props/read.js";
import { h, type VChild, type VNode } from "../../vdom/index.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { tableFallback } from "./degrade.js";
import { deriveGraphNodes } from "./derive.js";
import { placeLabels } from "./labels.js";
import { graphNodes } from "./index.js";

const example: Props = {
  type: "graph-nodes",
  id: "gr",
  nodes: [{ id: "a" }, { id: "b" }],
  edges: [{ from: "a", to: "b" }],
};

const hub: Props = {
  type: "graph-nodes",
  id: "g",
  nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
  edges: [
    { from: "a", to: "b" },
    { from: "c", to: "a" },
  ],
  selected: "a",
};

const golden: Props = {
  type: "graph-nodes",
  id: "gn",
  nodes: [
    { id: "ana", label: "Ana" },
    { id: "bo", label: "Bo" },
    { id: "cy", label: "Cy", tone: "accent" },
    { id: "dee", label: "Dee" },
    { id: "eve", label: "Eve with a longer name" },
  ],
  edges: [
    { from: "ana", to: "bo" },
    { from: "ana", to: "cy", label: "knows" },
    { from: "bo", to: "dee", directed: false },
    { from: "cy", to: "dee" },
    { from: "dee", to: "eve" },
    { from: "bo", to: "ana" },
    { from: "cy", to: "cy", label: "self" },
  ],
  selected: "cy",
};

interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const childrenOf = (n: VNode): VNode[] =>
  n.children.filter((c: VChild): c is VNode => typeof c !== "string");

function walk(nodes: readonly VNode[], visit: (n: VNode) => void): void {
  for (const n of nodes) {
    visit(n);
    walk(childrenOf(n), visit);
  }
}

const num = (v: unknown): number => (typeof v === "number" ? v : Number.NaN);

function findKeyed(nodes: readonly VNode[], key: string): VNode | undefined {
  let found: VNode | undefined;
  walk(nodes, (n) => {
    if (found === undefined && n.attrs["data-key"] === key) found = n;
  });
  return found;
}

/** Body rectangles of the node groups, in draw order. */
function nodeRects(nodes: readonly VNode[]): Rect[] {
  const out: Rect[] = [];
  walk(nodes, (n) => {
    const key = n.attrs["data-key"];
    if (typeof key !== "string" || !key.startsWith("node:")) return;
    const body = childrenOf(n).find((c) => c.tag === "rect");
    if (body)
      out.push({
        x: num(body.attrs["x"]),
        y: num(body.attrs["y"]),
        w: num(body.attrs["width"]),
        h: num(body.attrs["height"]),
      });
  });
  return out;
}

const disjoint = (rs: readonly Rect[]): boolean =>
  rs.every((a, i) =>
    rs
      .slice(i + 1)
      .every((b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y),
  );

const insideCanvas = (rs: readonly Rect[], width: number, height: number): boolean =>
  rs.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= width && r.y + r.h <= height);

const renderOf = (p: Props, width = 480, height = 220): VNode[] =>
  graphNodes.render(p, contextFor([p], width, height));

describe("graph-nodes", () => {
  it("describes the YAML example", () => {
    const ctx = contextFor([example], 480, 220);
    expect(graphNodes.describe(example, graphNodes.derive(example, ctx), ctx)).toBe(
      "Graph of 2 nodes and 1 edges; selected none with 0 neighbors",
    );
  });

  it("renders the YAML example with a11y keys and attributes", () => {
    const nodes = renderOf(example);
    const svg = draw(graphNodes, [example], 0).svg;
    expect(svg).toContain('data-primitive="graph-nodes"');
    expect(svg).toContain('data-id="gr"');
    expect(findKeyed(nodes, "node:a")).toBeDefined();
    expect(findKeyed(nodes, "node:b")).toBeDefined();
    expect(svg).toMatch(/data-key="edge:a[^"]*b"/);
  });

  it("marks the selected node and its neighbours when the selection binding changes", () => {
    const first = renderOf(hub);
    expect(findKeyed(first, "node:a")?.attrs["data-state"]).toBe("selected");
    expect(findKeyed(first, "node:b")?.attrs["data-state"]).toBe("neighbor");
    expect(findKeyed(first, "node:c")?.attrs["data-state"]).toBe("neighbor");
    const moved = renderOf({ ...hub, selected: "b" });
    expect(findKeyed(moved, "node:b")?.attrs["data-state"]).toBe("selected");
    expect(findKeyed(moved, "node:c")?.attrs["data-state"]).toBe("plain");
    expect(findKeyed(moved, "node:a")?.attrs["data-state"]).toBe("neighbor");
  });

  it("walks the nodes in order when a step-through gives no stages", () => {
    const chain = {
      id: "c",
      nodes: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
        { id: "c2", label: "C" },
      ],
      edges: [
        { from: "a", to: "b" },
        { from: "b", to: "c2" },
      ],
    };
    const at = (step: number, key: string): unknown =>
      findKeyed(renderOf({ ...chain, step }), key)?.attrs["data-state"];
    expect([at(0, "node:a"), at(0, "node:b")]).toEqual(["selected", "pending"]);
    expect([at(1, "node:a"), at(1, "node:b"), at(1, "node:c2")]).toEqual([
      "plain",
      "selected",
      "pending",
    ]);
  });
});

describe("graph-nodes — derivation, malformed input and arrowheads", () => {
  it("derives the degree of the selected node and reacts to the selection", () => {
    expect(deriveGraphNodes(hub)).toEqual({ degree: 2 });
    expect(deriveGraphNodes({ ...hub, selected: "b" })).toEqual({ degree: 1 });
    expect(deriveGraphNodes({ ...hub, selected: undefined })).toEqual({ degree: 0 });
  });

  it("ignores malformed edges and self-loops when deriving", () => {
    const noisy: Props = {
      ...hub,
      edges: [{ from: "a", to: "b" }, "junk", { from: "a" }, { from: "a", to: "a" }],
    };
    expect(deriveGraphNodes(noisy)).toEqual({ degree: 1 });
  });

  it("derive and describe never throw on malformed props", () => {
    const bad: Props = { type: "graph-nodes", id: "x", nodes: "many", edges: null, selected: 3 };
    const ctx = contextFor([bad], 480, 220);
    expect(() => graphNodes.derive(bad, ctx)).not.toThrow();
    expect(() => graphNodes.describe(bad, graphNodes.derive(bad, ctx), ctx)).not.toThrow();
  });

  it("omits the arrowhead on an undirected edge", () => {
    const nodes = renderOf({ ...example, edges: [{ from: "a", to: "b", directed: false }] });
    const edge = findKeyed(nodes, "edge:a>b");
    const drawn = (n: VNode | undefined): VNode[] =>
      n ? childrenOf(n).filter((c) => !("data-hit" in c.attrs)) : [];
    expect(drawn(edge)).toHaveLength(1);
    expect(drawn(findKeyed(renderOf(example), "edge:a>b"))).toHaveLength(2);
  });
});

describe("graph-nodes rejections and layout", () => {
  it("refuses invalid graphs with RenderError", () => {
    const cases: Props[] = [
      { ...example, nodes: [{ id: "a" }, { id: "a" }] },
      { ...example, nodes: [{ id: "" }] },
      { ...example, edges: [{ from: "a", to: "zz" }] },
      { ...example, selected: "zz" },
      {
        ...example,
        nodes: Array.from({ length: 41 }, (_, i) => ({ id: `n${String(i)}` })),
        edges: [],
      },
    ];
    for (const p of cases) expect(() => renderOf(p)).toThrow(RenderError);
  });

  it("refuses a canvas too small for the graph", () => {
    expect(() => renderOf(example, 60, 40)).toThrow(RenderError);
  });

  it("maps to a table with one row per node", () => {
    const table = tableFallback(hub, contextFor([hub], 480, 220));
    expect(table).toMatchObject({ type: "table", id: "g" });
    expect(table["rows"]).toEqual([
      { id: "a", label: "a", neighbors: "b, c" },
      { id: "b", label: "b", neighbors: "a" },
      { id: "c", label: "c", neighbors: "a" },
    ]);
  });

  it("places labels clear of nodes and drops labels with no room", () => {
    const node = { x: 100, y: 100, w: 80, h: 40 };
    const bounds = { x: 0, y: 0, w: 400, h: 300 };
    const clear = placeLabels([{ text: "knows", at: { x: 140, y: 150 } }], [node], bounds);
    expect(clear).toEqual([{ x: 140, y: 150, text: "knows" }]);
    const moved = placeLabels([{ text: "knows", at: { x: 140, y: 120 } }], [node], bounds);
    expect(moved).toEqual([{ x: 140, y: 96, text: "knows" }]);
    const blocked = placeLabels(
      [{ text: "knows", at: { x: 140, y: 120 } }],
      [{ x: 0, y: 0, w: 400, h: 300 }],
      bounds,
    );
    expect(blocked).toEqual([]);
  });
});

describe("graph-nodes golden and canvas", () => {
  it("keeps the golden graph inside the canvas with no overlapping nodes", () => {
    const rects = nodeRects(renderOf(golden, 480, 300));
    expect(rects).toHaveLength(5);
    expect(disjoint(rects)).toBe(true);
    expect(insideCanvas(rects, 480, 300)).toBe(true);
  });

  it("keeps every drawing inside the canvas, or refuses it", () => {
    const arb = fc.record({
      n: fc.integer({ min: 1, max: 12 }),
      pairs: fc.array(fc.tuple(fc.nat(11), fc.nat(11)), { maxLength: 18 }),
      width: fc.integer({ min: 120, max: 720 }),
      height: fc.integer({ min: 100, max: 520 }),
    });
    fc.assert(
      fc.property(arb, ({ n, pairs, width, height }) => {
        const ids = Array.from({ length: n }, (_, i) => `n${String(i)}`);
        const edges = pairs.map(([a, b]) => ({ from: ids[a % n] ?? "", to: ids[b % n] ?? "" }));
        const p: Props = { type: "graph-nodes", id: "p", nodes: ids.map((id) => ({ id })), edges };
        let nodes: VNode[];
        try {
          nodes = renderOf(p, width, height);
        } catch (error) {
          return error instanceof RenderError;
        }
        return (
          outOfBounds(h("g", {}, nodes), width, height).length === 0 &&
          disjoint(nodeRects(nodes)) &&
          insideCanvas(nodeRects(nodes), width, height)
        );
      }),
      { numRuns: 80 },
    );
  });

  it("matches the golden", async () => {
    const drawn = draw(graphNodes, [golden], 0, { width: 480, height: 300 });
    await expect(drawn.svg).toMatchFileSnapshot("__golden__/graph-nodes.svg");
  });
});

describe("graph-nodes step-through", () => {
  const process: Props = {
    type: "graph-nodes",
    id: "p",
    nodes: [
      { id: "q", label: "query", stage: 0 },
      { id: "k", label: "keys", stage: 1 },
      { id: "s", label: "scores", stage: 2 },
    ],
    edges: [
      { from: "q", to: "s", stage: 2 },
      { from: "k", to: "s", stage: 2 },
    ],
  };
  const stateOf = (step: number): Record<string, unknown> => {
    const svg = draw(graphNodes, [{ ...process, step }], 0).svg;
    return Object.fromEntries(
      ["q", "k", "s"].map((id) => [
        id,
        new RegExp(`data-key="node:${id}" data-state="(\\w+)"`).exec(svg)?.[1],
      ]),
    );
  };

  it("accents the current stage, dims later ones and leaves earlier ones plain", () => {
    expect(stateOf(1)).toEqual({ q: "plain", k: "selected", s: "pending" });
    expect(stateOf(2)).toEqual({ q: "plain", k: "plain", s: "selected" });
  });

  it("dims edges whose stage has not come", () => {
    expect(draw(graphNodes, [{ ...process, step: 0 }], 0).svg).toContain(
      'data-key="edge:q&gt;s" data-edge="q-s" data-state="pending" opacity="0.55"',
    );
  });
});
