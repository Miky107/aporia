import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { h } from "../vdom/index.js";
import { displayProblems, paintedProblems, type DisplayProblemCode } from "./display.js";

type Json = Record<string, unknown>;

const parabola = (primitives: Json[] = [], extra: Json = {}): Json => ({
  version: "2",
  model: {
    kind: "function",
    expr: "x^2/4",
    domain: [-4, 4],
    params: { px: { init: 1, range: [-4, 4], step: 0.1 } },
    derived: { py: "$px^2/4" },
    checks: [{ at: { x: 2 }, expect: { y: 1 } }],
  },
  primitives: [
    {
      type: "axes",
      id: "ax",
      x: { range: [-4, 4], label: "x" },
      y: { range: [-1, 4], label: "y" },
    },
    { type: "curve", id: "f", of: "model", on: "ax" },
    { type: "point", id: "p", at: { x: "$px", y: "$py" }, label: "P", on: "ax" },
    { type: "label-readout", id: "alt", value: "$py", label: "height of P", corner: "top-left" },
    ...primitives,
  ],
  interaction: [
    { kind: "slider", id: "i-p", label: "Position of P", sets: "px", range: [-4, 4], step: 0.1 },
  ],
  ...extra,
});

const STAGES = [
  "Right atrium",
  "Right ventricle",
  "Lungs",
  "Left atrium",
  "Left ventricle",
  "Aorta",
  "Body",
  "Veins",
  "Capillaries",
];

const cycle = (labels: readonly (string | undefined)[]): Json => {
  const ids = labels.map((_, i) => `stage_${String(i)}`);
  return {
    version: "2",
    model: {
      kind: "graph",
      data: { nodes: ids.map((id) => ({ id })), links: [] },
      checks: [{ structure: "acyclic" }],
    },
    primitives: [
      {
        type: "graph-nodes",
        id: "loop",
        nodes: ids.map((id, i) => ({
          id,
          ...(labels[i] === undefined ? {} : { label: labels[i] }),
        })),
        edges: ids.map((id, i) => ({ from: id, to: ids[(i + 1) % ids.length], directed: true })),
      },
    ],
  };
};

const codes = (input: unknown, options = {}): DisplayProblemCode[] => [
  ...new Set(displayProblems(input, options).map((p) => p.code)),
];

beforeAll(async () => {
  await loadAllRenderers();
});

describe("displayProblems", () => {
  it("passes a figure whose params, readouts and labels are all bound and placed", () => {
    expect(displayProblems(parabola())).toEqual([]);
  });

  it("passes a long cycle drawn as a ring", () => {
    expect(displayProblems(cycle(STAGES))).toEqual([]);
  });

  it("rejects a spec the runtime can only show as a table or text", () => {
    const broken = parabola([], { bindings: [{ param: "px", to: ["nowhere.at"] }] });
    expect(codes(broken)).toEqual(["invalid_spec"]);
    expect(codes({ version: "2" })).toEqual(["invalid_spec"]);
  });

  it("rejects a figure with a primitive replaced by its fallback", () => {
    expect(codes(cycle(STAGES), { width: 240, height: 150 })).toContain("degraded");
  });

  it("rejects a control that sets a param nothing declares", () => {
    const spec = parabola([], {
      interaction: [{ kind: "slider", id: "i-k", label: "k", sets: "k", range: [0, 1], step: 0.1 }],
    });
    expect(codes(spec)).toContain("unbound_param");
  });

  it("rejects a readout that reads a primitive that does not exist", () => {
    expect(
      codes(
        parabola([
          {
            type: "label-readout",
            id: "ghost",
            value: "missing.area",
            label: "area",
            corner: "top-right",
          },
        ]),
      ),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/^(invalid_spec|unbound_readout)$/)]));
  });

  it("rejects a raw identifier painted as a label", () => {
    expect(codes(cycle(STAGES.map((l, i) => (i === 0 ? undefined : l))))).toContain("raw_id_label");
  });

  it("rejects labels drawn on top of each other", () => {
    const twin = { type: "point", id: "q", at: { x: "$px", y: "$py" }, label: "Q", on: "ax" };
    expect(codes(parabola([twin]))).toContain("text_overlap");
  });

  it("never throws on garbage", () => {
    for (const input of [null, 42, "spec", [], { primitives: "x" }])
      expect(() => displayProblems(input)).not.toThrow();
  });

  it("rejects text cut off by the canvas edge, following group translations", () => {
    const tree = h("svg", {}, [
      h("g", { transform: "translate(600, 0)" }, [h("text", { x: 30, y: 20 }, ["outlet"])]),
    ]);
    expect(paintedProblems(tree, new Set(), 640, 400).map((p) => p.code)).toEqual(["text_outside"]);
    const inside = h("svg", {}, [
      h("g", { transform: "translate(500, 0)" }, [h("text", { x: 30, y: 20 }, ["outlet"])]),
    ]);
    expect(paintedProblems(inside, new Set(), 640, 400)).toEqual([]);
  });
});
