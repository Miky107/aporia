import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createLocale } from "../../i18n/locale.js";
import { RenderError, type Props } from "../../props/read.js";
import { h, type VChild, type VNode } from "../../vdom/index.js";
import { graphNodes } from "../graph-nodes/index.js";
import { contextFor, draw, outOfBounds } from "../text-structure.harness.js";
import { toGraphNodes } from "./degrade.js";
import { deriveStateMachine } from "./derive.js";
import { stateMachine } from "./index.js";

const example: Props = {
  type: "state-machine",
  id: "sm",
  states: [{ id: "q0" }, { id: "q1", accepting: true }],
  transitions: [{ from: "q0", to: "q1", on: "a" }],
  current: "q0",
};

/** Accepts exactly the word "ab". */
const ab: Props = {
  type: "state-machine",
  id: "ab",
  states: [{ id: "q0" }, { id: "q1" }, { id: "q2", accepting: true }],
  transitions: [
    { from: "q0", to: "q1", on: "a" },
    { from: "q1", to: "q2", on: "b" },
  ],
  current: "q0",
};

const golden: Props = {
  type: "state-machine",
  id: "parity",
  states: [{ id: "even", accepting: true }, { id: "odd" }, { id: "trap" }],
  transitions: [
    { from: "even", to: "odd", on: "a" },
    { from: "odd", to: "even", on: "a" },
    { from: "even", to: "even", on: "b" },
    { from: "odd", to: "odd", on: "b" },
    { from: "even", to: "trap", on: "c" },
    { from: "trap", to: "trap", on: "c" },
  ],
  current: "odd",
  input: "aabc",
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

function texts(nodes: readonly VNode[]): string[] {
  const out: string[] = [];
  walk(nodes, (n) => {
    for (const c of n.children) if (typeof c === "string") out.push(c);
  });
  return out;
}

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

const renderOf = (p: Props, width = 480, height = 260): VNode[] =>
  stateMachine.render(p, contextFor([p], width, height));

const verdictOf = (p: Props): number => Number(deriveStateMachine(p)["accepted"]);

describe("state-machine", () => {
  it("describes the YAML example", () => {
    const ctx = contextFor([example], 480, 260);
    expect(stateMachine.describe(example, stateMachine.derive(example, ctx), ctx)).toBe(
      "Automaton with 2 states, at q0, input none",
    );
  });

  it("renders the YAML example with keyed states, transitions and a caption", () => {
    const nodes = renderOf(example);
    const svg = draw(stateMachine, [example], 0, { width: 480, height: 260 }).svg;
    expect(svg).toContain('data-primitive="state-machine"');
    expect(svg).toContain('data-id="sm"');
    expect(findKeyed(nodes, "node:q0")).toBeDefined();
    expect(findKeyed(nodes, "node:q1")).toBeDefined();
    expect(svg).toMatch(/data-key="edge:q0[^"]*q1"/);
    expect(texts(nodes)).toContain("start q0 · input none");
  });

  it("accents the current state when the current binding changes", () => {
    expect(findKeyed(renderOf(ab), "node:q0")?.attrs["data-state"]).toBe("selected");
    const moved = renderOf({ ...ab, current: "q2" });
    expect(findKeyed(moved, "node:q2")?.attrs["data-state"]).toBe("selected");
    expect(findKeyed(moved, "node:q0")?.attrs["data-state"]).toBe("plain");
  });

  it("changes the caption and the verdict when the input binding changes", () => {
    const verdict = (input: string | undefined): string | undefined =>
      texts(renderOf({ ...ab, input })).find((t) => t.startsWith("start"));
    expect(verdict("ab")).toBe("start q0 · input ab · accepted");
    expect(verdict("a")).toBe("start q0 · input a · rejected");
    expect(verdict("")).toBe("start q0 · input ε · rejected");
    expect(verdict(undefined)).toBe("start q0 · input none");
  });

  it("derives accepted as 1 for a word the machine accepts and 0 otherwise", () => {
    expect(verdictOf({ ...ab, input: "ab" })).toBe(1);
    expect(verdictOf({ ...ab, input: "a" })).toBe(0);
    expect(verdictOf({ ...ab, input: "abb" })).toBe(0);
    expect(verdictOf({ ...ab, input: "z" })).toBe(0);
    expect(verdictOf(ab)).toBe(0);
  });
});

describe("state-machine transitions and refusals", () => {
  it("takes the longest matching symbol at each step", () => {
    const longest: Props = {
      type: "state-machine",
      id: "l",
      states: [{ id: "q0" }, { id: "q2", accepting: true }],
      transitions: [
        { from: "q0", to: "q0", on: "a" },
        { from: "q0", to: "q2", on: "ab" },
      ],
    };
    expect(verdictOf({ ...longest, input: "ab" })).toBe(1);
    expect(verdictOf({ ...longest, input: "a" })).toBe(0);
  });

  it("breaks ties between equal symbols by the first listed transition", () => {
    const tie: Props = {
      type: "state-machine",
      id: "t",
      states: [{ id: "q0" }, { id: "q1" }, { id: "q2", accepting: true }],
      transitions: [
        { from: "q0", to: "q1", on: "x" },
        { from: "q0", to: "q2", on: "x" },
      ],
    };
    expect(verdictOf({ ...tie, input: "x" })).toBe(0);
  });

  it("starts from the first listed state", () => {
    const first: Props = {
      type: "state-machine",
      id: "s",
      states: [{ id: "q1", accepting: true }, { id: "q0" }],
      transitions: [],
      input: "",
    };
    expect(verdictOf(first)).toBe(1);
    expect(verdictOf({ ...first, states: [{ id: "q0" }, { id: "q1", accepting: true }] })).toBe(0);
  });

  it("refuses invalid machines with RenderError", () => {
    const cases: Props[] = [
      { ...example, transitions: [{ from: "q0", to: "q1", on: "" }] },
      { ...example, transitions: [{ from: "q0", to: "zz", on: "a" }] },
      { ...example, current: "zz" },
      { ...example, states: [{ id: "" }, { id: "q1" }] },
      {
        ...example,
        states: Array.from({ length: 41 }, (_, i) => ({ id: `s${String(i)}` })),
        transitions: [],
        current: undefined,
      },
    ];
    for (const p of cases) expect(() => renderOf(p)).toThrow(RenderError);
  });
});

describe("state-machine mapping and malformed input", () => {
  it("derive and describe never throw on malformed props", () => {
    const bad: Props = {
      type: "state-machine",
      id: "x",
      states: 4,
      transitions: [{ from: "q0" }, "junk"],
      current: 2,
      input: 7,
    };
    const ctx = contextFor([bad], 480, 260);
    expect(() => stateMachine.derive(bad, ctx)).not.toThrow();
    expect(() => stateMachine.describe(bad, stateMachine.derive(bad, ctx), ctx)).not.toThrow();
  });

  it("maps to a graph with accepting states labelled and the current state selected", () => {
    const ctx = contextFor([example], 480, 260);
    expect(toGraphNodes(example, ctx)).toEqual({
      type: "graph-nodes",
      id: "sm",
      nodes: [
        { id: "q0", label: "q0" },
        { id: "q1", label: "q1 (accepting)" },
      ],
      edges: [{ from: "q0", to: "q1", label: "a", directed: true }],
      selected: "q0",
    });
    const locale = createLocale("es", { "automaton.accepting": "{state} (aceptante)" });
    const translated = toGraphNodes(example, { ...ctx, locale });
    expect(translated["nodes"]).toEqual([
      { id: "q0", label: "q0" },
      { id: "q1", label: "q1 (aceptante)" },
    ]);
  });

  it("maps a current state that is not a state to a graph without a selection", () => {
    const mapped = toGraphNodes({ ...example, current: "zz" }, contextFor([example], 480, 260));
    expect(mapped).not.toHaveProperty("selected");
    expect(() => graphNodes.render(mapped, contextFor([mapped], 480, 260))).not.toThrow();
  });
});

describe("state-machine canvas and golden", () => {
  it("keeps the example's states inside the canvas with no overlap", () => {
    const rects = nodeRects(renderOf(example));
    expect(rects).toHaveLength(2);
    expect(disjoint(rects)).toBe(true);
    expect(insideCanvas(rects, 480, 260)).toBe(true);
  });

  it("keeps every drawing inside the canvas, or refuses it", () => {
    const arb = fc.record({
      n: fc.integer({ min: 1, max: 6 }),
      pairs: fc.array(fc.tuple(fc.nat(5), fc.nat(5), fc.constantFrom("a", "b", "ab", "")), {
        maxLength: 10,
      }),
      current: fc.integer({ min: 0, max: 7 }),
      input: fc.array(fc.constantFrom("a", "b"), { maxLength: 6 }).map((xs) => xs.join("")),
      width: fc.integer({ min: 120, max: 720 }),
      height: fc.integer({ min: 100, max: 520 }),
    });
    fc.assert(
      fc.property(arb, ({ n, pairs, current, input, width, height }) => {
        const ids = Array.from({ length: n }, (_, i) => `s${String(i)}`);
        const transitions = pairs.map(([a, b, on]) => ({
          from: ids[a % n] ?? "",
          to: ids[b % n] ?? "",
          on,
        }));
        const p: Props = {
          type: "state-machine",
          id: "p",
          states: ids.map((id, i) => ({ id, accepting: i === 0 })),
          transitions,
          current: `s${String(current)}`,
          input,
        };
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
    const drawn = draw(stateMachine, [golden], 0, { width: 480, height: 300 });
    await expect(drawn.svg).toMatchFileSnapshot("__golden__/state-machine.svg");
  });
});

it("renders localized state labels while retaining ids for transitions", () => {
  const tree = renderOf({
    ...example,
    states: [
      { id: "q0", label: "Inicio" },
      { id: "q1", label: "Identificador", accepting: true },
    ],
  });
  expect(texts(tree)).toContain("Inicio");
  expect(texts(tree)).toContain("Identificador");
});
