import { describe, expect, it } from "vitest";
import type { SceneSpec } from "../../contracts.js";
import { validateScene } from "../index.js";
import { catalog } from "../testing/fixtures.js";
import { calloutPieces } from "./callouts.js";

type Primitive = SceneSpec["primitives"][number];

const spec = (
  target: Primitive,
  targets: readonly string[],
  data?: Record<string, unknown>,
): SceneSpec => ({
  version: "2",
  model: { kind: "custom", domain: [0, 1], checks: [], ...(data ? { data } : {}) },
  primitives: [
    target,
    {
      type: "callouts",
      id: "notes",
      items: targets.map((t, k) => ({ n: k + 1, target: t, label: "Note" })),
    },
  ],
});

/** Messages of the callout rule only. */
const targetErrors = (s: SceneSpec): string[] =>
  validateScene(s, catalog)
    .violations.filter((v) => v.rule === "callout-targets-resolve")
    .map((v) => v.message);

const pipeline: Primitive = {
  type: "graph-nodes",
  id: "flow",
  nodes: [
    { id: "src", label: "Source" },
    { id: "ir", label: "IR" },
    { id: "bin", label: "Binary" },
  ],
  edges: [
    { from: "src", to: "ir" },
    { from: "ir", to: "bin" },
  ],
};

describe("callout targets — structure primitives", () => {
  it("resolves graph-nodes nodes and edges (`<from>-<to>`)", () => {
    expect(targetErrors(spec(pipeline, ["flow", "flow.src", "flow.ir", "flow.ir-bin"]))).toEqual(
      [],
    );
  });

  it("lists the valid targets of the primitive when a piece is missing", () => {
    expect(targetErrors(spec(pipeline, ["flow.torch"]))).toEqual([
      "graph-nodes 'flow' has no 'torch' to point at; valid targets of flow: src, ir, bin, src-ir, ir-bin (as 'flow.<id>'), or 'flow' for the whole primitive",
    ]);
  });

  it("names the primitives when the owner is missing, and says when a type has no pieces", () => {
    expect(targetErrors(spec(pipeline, ["nobody.x"]))).toEqual([
      "no primitive with id 'nobody'; primitives: flow",
    ]);
    const frame: Primitive = { type: "text-frame", id: "tf", text: "hello" };
    expect(targetErrors(spec(frame, ["tf.word"]))).toEqual([
      "text-frame 'tf' has no 'word' to point at; it has no pieces to point at; target 'tf' to point at it whole",
    ]);
  });

  it("cuts a long list of valid targets", () => {
    const nodes = Array.from({ length: 20 }, (_, k) => ({ id: `n${String(k)}` }));
    const [message] = targetErrors(spec({ ...pipeline, nodes, edges: [] }, ["flow.zz"]));
    expect(message).toContain("n15, … (4 more)");
  });

  it("reads timeline events from model.data when the prop is absent", () => {
    const timeline = { type: "timeline", id: "t" } as unknown as Primitive;
    const data = { events: [{ id: "e9", at: "1", label: "Nine" }] };
    expect(calloutPieces(timeline, spec(timeline, [], data))).toEqual(["e9"]);
  });

  it("lists code spans and lines, and accepts a bare line number", () => {
    const code = {
      type: "code",
      id: "c",
      text: "a\nb",
      startLine: 3,
      spans: [{ id: "head", line: 3 }],
    };
    const s = spec(code, ["c.4", "c.L3", "c.head"]);
    expect(calloutPieces(code as unknown as Primitive, s)).toEqual(["head", "L3", "L4"]);
    expect(targetErrors(s)).toEqual([]);
  });
});

describe("callout targets — pieces by type", () => {
  it.each([
    [{ type: "tree", id: "t", nodes: [{ id: "root" }, { id: "kid", parent: "root" }] }, "kid"],
    [
      {
        type: "state-machine",
        id: "t",
        states: [{ id: "q0" }, { id: "q1" }],
        transitions: [{ from: "q0", to: "q1", on: "a" }],
      },
      "q0-q1",
    ],
    [{ type: "timeline", id: "t", events: [{ id: "e1", at: "1", label: "One" }] }, "e1"],
    [
      {
        type: "argument-map",
        id: "t",
        claim: { id: "c", text: "C" },
        grounds: [{ id: "g", text: "G" }],
        warrants: [{ id: "w", text: "W", links: ["g"] }],
        rebuttals: [{ id: "r", text: "R", against: "c" }],
      },
      "r",
    ],
    [{ type: "parts-map", id: "t", regions: [{ id: "lung", label: "Lung" }] }, "lung"],
    [{ type: "annotated-text", id: "t", on: "tf", spans: [{ id: "s1", start: 0, end: 2 }] }, "s1"],
  ] as const)("resolves the pieces of %o", (target, piece) => {
    const s = spec(target, [`t.${piece}`]);
    expect(targetErrors(s)).toEqual([]);
    expect(targetErrors(spec(target as unknown as Primitive, ["t.missing"]))).toHaveLength(1);
  });
});

describe("callout targets — plots and assemblies", () => {
  it("accepts marks on the axes of a frame, and only x on a number line", () => {
    const axes: Primitive = { type: "axes", id: "ax", x: { range: [0, 4] }, y: { range: [0, 1] } };
    expect(targetErrors(spec(axes, ["ax.x=2", "ax.y=0.5", "ax.x=-1.5"]))).toEqual([]);
    expect(targetErrors(spec(axes, ["ax.z=1"]))).toHaveLength(1);
    const line: Primitive = { type: "number-line", id: "nl", range: [0, 4] };
    expect(targetErrors(spec(line, ["nl.x=1"]))).toEqual([]);
    expect(targetErrors(spec(line, ["nl.y=1"]))).toHaveLength(1);
  });

  it("resolves the pieces of an assembly", () => {
    const parts: Primitive = {
      type: "assembly",
      id: "a",
      pieces: [
        {
          id: "base",
          points: [
            [0, 0],
            [1, 0],
            [1, 1],
          ],
        },
      ],
    };
    expect(targetErrors(spec(parts, ["a.base"]))).toEqual([]);
    expect(targetErrors(spec(parts, ["a.lid"]))).toHaveLength(1);
  });
});
