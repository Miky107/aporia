import { describe, expect, it } from "vitest";
import { RenderError, type Props } from "../../props/read.js";
import { color } from "../shared/tones.js";
import { draw } from "../text-structure.harness.js";
import { parseGraph } from "./graph.js";
import { graphNodes } from "./index.js";
import { onAnyLine, placeEdgeLabels } from "./labels.js";
import { planAt } from "./draw.js";
import { pinnedFit } from "./pinned.js";
import { placeIsolated } from "./plan.js";

const svgOf = (props: Props): string => draw(graphNodes, [props], 0).svg;

const dfa: Props = {
  type: "graph-nodes",
  id: "d",
  nodes: [
    { id: "q0", label: "q0", sub: "start" },
    { id: "q1", label: "q1", tone: "accent", accept: true },
    { id: "q2", label: "q2", tone: "tension" },
  ],
  edges: [
    { from: "q0", to: "q1", label: "a" },
    { from: "q1", to: "q2", label: "b", tone: "tension", dashed: true },
  ],
};

describe("graph-nodes look", () => {
  it("draws a subtitle, an accept ring and a tinted fill", () => {
    const svg = svgOf(dfa);
    expect(svg).toContain(">start<");
    expect(svg).toContain('fill-opacity="0.14"');
    const q1 = svg.slice(svg.indexOf('data-key="node:q1"'));
    expect(q1.slice(0, q1.indexOf("</g>")).match(/<rect/g)).toHaveLength(3);
  });

  it("dashes an edge and paints it in its tone", () => {
    const svg = svgOf(dfa);
    const edge = svg.slice(svg.indexOf('data-key="edge:q1&gt;q2"'));
    expect(edge.slice(0, edge.indexOf("</g>"))).toContain('stroke-dasharray="5 4"');
    expect(edge.slice(0, edge.indexOf("</g>"))).toContain(`stroke="${color("tension")}"`);
  });

  it("gives every edge a wide invisible hit path and its name", () => {
    const svg = svgOf(dfa);
    expect(svg.match(/data-hit=""/g)).toHaveLength(2);
    expect(svg).toContain('data-edge="q0-q1"');
  });
});

describe("graph-nodes edges", () => {
  it("reverses an edge when its reversed flag is truthy, keeping its name", () => {
    const flipped = parseGraph({ ...dfa, edges: [{ from: "q0", to: "q1", reversed: 1 }] });
    expect(flipped.edges[0]).toMatchObject({ from: "q1", to: "q0", id: "q0-q1" });
    const kept = parseGraph({ ...dfa, edges: [{ from: "q0", to: "q1", reversed: 0 }] });
    expect(kept.edges[0]).toMatchObject({ from: "q0", to: "q1" });
  });

  it("accents only the selected edge", () => {
    const svg = svgOf({ ...dfa, selected: "q1-q2" });
    expect(svg).toContain('data-edge="q1-q2" data-state="selected"');
    expect(svg).toContain('data-edge="q0-q1" data-state="plain"');
    expect(svg).toContain('data-key="node:q1" data-state="plain"');
  });

  it("still refuses a selection that names neither a node nor an edge", () => {
    expect(() => svgOf({ ...dfa, selected: "zz" })).toThrow(RenderError);
  });
});

describe("graph-nodes placement", () => {
  it("puts an isolated node after the connected node listed before it", () => {
    const layers = new Map([
      ["a", 0],
      ["b", 1],
      ["c", 0],
    ]);
    const placed = placeIsolated(["a", "b", "c"], [["a", "b"]], layers);
    expect(placed.get("c")).toBe(2);
    expect(
      placeIsolated(
        ["a", "b"],
        [],
        new Map([
          ["a", 0],
          ["b", 0],
        ]),
      ).get("b"),
    ).toBe(0);
  });

  it("honours given positions, and falls back when two boxes would overlap", () => {
    const region = { x: 0, y: 0, w: 400, h: 200 };
    const at = (x: number, y: number) => ({ x, y });
    const graph = parseGraph({
      ...dfa,
      nodes: [
        { id: "q0", ...at(0.1, 0.5) },
        { id: "q1", ...at(0.5, 0.2) },
        { id: "q2", ...at(0.9, 0.8) },
      ],
    });
    const fit = pinnedFit(graph, planAt(graph), region);
    const q1 = fit?.boxes.get("q1");
    expect(q1 && q1.x + q1.w / 2).toBeCloseTo(200);
    const crowded = parseGraph({
      ...dfa,
      nodes: ["q0", "q1", "q2"].map((id) => ({ id, x: 0.5, y: 0.5 })),
    });
    expect(pinnedFit(crowded, planAt(crowded), region)).toBeUndefined();
  });

  it("keeps an edge label off every line", () => {
    const line = [
      { x: 0, y: 50 },
      { x: 200, y: 50 },
    ];
    const [label] = placeEdgeLabels(
      [{ text: "label", at: { x: 100, y: 50 }, normal: { x: 0, y: -1 } }],
      [],
      { x: 0, y: 0, w: 200, h: 100 },
      [line],
    );
    expect(label).toBeDefined();
    const box = { x: (label?.x ?? 0) - 15.5, y: (label?.y ?? 0) - 10, w: 31, h: 13 };
    expect(onAnyLine(box, [line])).toBe(false);
  });
});

it("falls back from authored paths hidden by unrelated nodes", () => {
  const graph = parseGraph({
    type: "graph-nodes",
    id: "references",
    nodes: [
      { id: "source", x: 0.1, y: 0.5 },
      { id: "unrelated", x: 0.5, y: 0.5 },
      { id: "target", x: 0.9, y: 0.5 },
    ],
    edges: [{ from: "source", to: "target" }],
  });
  expect(pinnedFit(graph, planAt(graph), { x: 0, y: 0, w: 500, h: 300 })).toBeUndefined();
});
