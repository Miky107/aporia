import { describe, expect, it } from "vitest";
import type { VNode } from "../../vdom/index.js";
import { draw, outOfBounds } from "../text-structure.harness.js";
import { toGraphNodes } from "./degrade.js";
import { tree } from "./index.js";

const sentence = {
  type: "tree",
  id: "t",
  root: "S",
  nodes: [
    { id: "S", label: "S" },
    { id: "NP", label: "NP", parent: "S" },
    { id: "VP", label: "VP", parent: "S" },
    { id: "D", label: "the", parent: "NP" },
    { id: "N", label: "cat", parent: "NP" },
    { id: "V", label: "sleeps", parent: "VP" },
  ],
};
const SIZE = { width: 480, height: 220 };

interface Box {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const num = (value: unknown): number => (typeof value === "number" ? value : Number.NaN);

/** Node boxes (the rect of every node group) in drawing order. */
function boxesOf(node: VNode): Box[] {
  const rect = node.children.find((c): c is VNode => typeof c !== "string" && c.tag === "rect");
  const own: Box[] =
    node.attrs["data-depth"] !== undefined && rect
      ? [
          {
            id: String(node.attrs["data-key"]),
            x: num(rect.attrs["x"]),
            y: num(rect.attrs["y"]),
            w: num(rect.attrs["width"]),
            h: num(rect.attrs["height"]),
          },
        ]
      : [];
  return [...own, ...node.children.flatMap((c) => (typeof c === "string" ? [] : boxesOf(c)))];
}

const overlaps = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("tree", () => {
  it("matches the golden", async () => {
    await expect(draw(tree, [sentence], 0, SIZE).svg).toMatchFileSnapshot("__golden__/tree.svg");
  });

  it("derives the depth and the leaves of the whole tree", () => {
    const { ctx } = draw(tree, [sentence], 0, SIZE);
    expect(tree.derive(sentence, ctx)).toEqual({ depth: 2, leaves: 3 });
  });

  it("describes with the catalog template", () => {
    const { ctx } = draw(tree, [sentence], 0, SIZE);
    expect(tree.describe(sentence, tree.derive(sentence, ctx), ctx)).toBe(
      "Tree of depth 2 with 3 leaves",
    );
  });

  it("never overlaps boxes and keeps them on the canvas", () => {
    const { nodes } = draw(tree, [sentence], 0, SIZE);
    const boxes = nodes.flatMap(boxesOf);
    expect(boxes).toHaveLength(6);
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) expect(overlaps(a, b), `${a.id} vs ${b.id}`).toBe(false);
    }
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });

  it("folds nodes below collapsedBelow and marks the parents at the limit", () => {
    const folded = { ...sentence, collapsedBelow: 1 };
    const { svg } = draw(tree, [folded], 0, SIZE);
    expect(svg).toContain("(+2)");
    expect(svg).toContain("(+1)");
    expect(svg).not.toContain('data-key="D"');
    expect(svg).toContain('data-key="NP"');
  });
});

describe("tree labels and orientation", () => {
  it("wraps long labels inside a taller box and keeps the full text in the tooltip", () => {
    const label = "Subordinate clause with a long name";
    const leaves = Array.from({ length: 4 }, (_, i) => ({
      id: `c${String(i)}`,
      label,
      parent: "R",
    }));
    const long = { type: "tree", id: "t", root: "R", nodes: [{ id: "R", label: "R" }, ...leaves] };
    const { svg, nodes } = draw(tree, [long], 0, SIZE);
    expect(svg).not.toContain("…");
    expect(svg).toContain(`<title>${label}</title>`);
    expect(svg).toContain(">Subordinate</text>");
    const boxes = nodes.flatMap(boxesOf);
    expect(boxes.every((b) => b.h > 24)).toBe(true);
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });

  it("lays the root at the left with depth growing rightwards when horizontal", () => {
    const side = { ...sentence, orientation: "horizontal" };
    const { nodes, svg } = draw(tree, [side], 0, SIZE);
    const boxes = new Map(nodes.flatMap(boxesOf).map((b) => [b.id, b] as const));
    const [root, np, cat] = ["S", "NP", "N"].map((id) => boxes.get(id));
    expect(root && np && cat).toBeTruthy();
    if (!root || !np || !cat) return;
    expect(np.x).toBeGreaterThan(root.x + root.w);
    expect(cat.x).toBeGreaterThan(np.x + np.w);
    expect(svg).toContain('data-orientation="horizontal"');
    const all = [...boxes.values()];
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1)) expect(overlaps(a, b), `${a.id} vs ${b.id}`).toBe(false);
    }
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });

  it("puts the fold mark after the box when horizontal", () => {
    const side = { ...sentence, orientation: "horizontal", collapsedBelow: 1 };
    const { svg, nodes } = draw(tree, [side], 0, SIZE);
    expect(svg).toContain("(+2)");
    expect(nodes.flatMap((n) => outOfBounds(n, SIZE.width, SIZE.height))).toEqual([]);
  });

  it("fits a chain too deep for top-down once laid out horizontally", () => {
    const chain = {
      type: "tree",
      id: "t",
      root: "n0",
      orientation: "horizontal",
      nodes: Array.from({ length: 6 }, (_, i) => ({
        id: `n${String(i)}`,
        ...(i > 0 ? { parent: `n${String(i - 1)}` } : {}),
      })),
    };
    expect(draw(tree, [chain], 0, SIZE).svg).toContain('data-key="n5"');
  });

  it("never prints NaN", () => {
    expect(draw(tree, [sentence], 0, SIZE).svg).not.toContain("NaN");
  });
});

describe("tree rejections and fallback", () => {
  it("rejects a parent that is not a node", () => {
    const bad = { type: "tree", id: "t", nodes: [{ id: "a" }, { id: "b", parent: "zz" }] };
    expect(() => draw(tree, [bad], 0, SIZE)).toThrow(/is not a node/);
  });

  it("rejects a cycle, which leaves nodes unconnected to the root", () => {
    const cyclic = {
      type: "tree",
      id: "t",
      root: "r",
      nodes: [{ id: "r" }, { id: "a", parent: "b" }, { id: "b", parent: "a" }],
    };
    expect(() => draw(tree, [cyclic], 0, SIZE)).toThrow(/without cycles/);
  });

  it("rejects several parentless nodes when no root is named", () => {
    const forest = { type: "tree", id: "t", nodes: [{ id: "a" }, { id: "b" }] };
    expect(() => draw(tree, [forest], 0, SIZE)).toThrow(/one root/);
  });

  it("throws when the leaves cannot fit the width", () => {
    const wide = {
      type: "tree",
      id: "t",
      root: "r",
      nodes: [
        { id: "r" },
        ...Array.from({ length: 12 }, (_, i) => ({ id: `c${String(i)}`, parent: "r" })),
      ],
    };
    expect(() => draw(tree, [wide], 0, SIZE)).toThrow(/too wide/);
  });

  it("throws when the depth cannot fit the height", () => {
    const chain = {
      type: "tree",
      id: "t",
      root: "n0",
      nodes: Array.from({ length: 6 }, (_, i) => ({
        id: `n${String(i)}`,
        ...(i > 0 ? { parent: `n${String(i - 1)}` } : {}),
      })),
    };
    expect(() => draw(tree, [chain], 0, SIZE)).toThrow(/too deep/);
  });

  it("degrades to the graph-nodes props: every node, one edge per parent", () => {
    const graph = toGraphNodes(sentence);
    expect(graph["type"]).toBe("graph-nodes");
    expect(graph["nodes"]).toHaveLength(6);
    expect(graph["edges"]).toHaveLength(5);
    expect(graph["edges"]).toContainEqual({ from: "S", to: "NP", directed: true });
  });
});
