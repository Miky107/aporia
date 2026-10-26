import { beforeAll, describe, expect, it } from "vitest";
import { loadAllRenderers } from "../renderers.js";
import { toSvgString, type VNode } from "../vdom/index.js";
import { createSceneInstance } from "./index.js";

const ROWS = Array.from({ length: 6 }, (_, i) => ({ k: `key${String(i)}`, v: i }));

const table = (id: string, rows = ROWS.slice(0, 2)): Record<string, unknown> => ({
  type: "table",
  id,
  columns: [
    { key: "k", label: "Key" },
    { key: "v", label: "Value" },
  ],
  rows,
});

/** A pipeline of tables stacked one region per stage, the way a join reads: no axes anywhere. */
const pipeline = (rows = ROWS.slice(0, 2)): Record<string, unknown> => ({
  version: "2",
  model: {
    kind: "custom",
    params: { stage: { init: 0, range: [0, 2], step: 1 } },
    checks: [{ invariant: "$stage >= 0" }],
  },
  layout: {
    regions: ["build", "probe", "result"].map((id) => ({ id, primitives: [`t_${id}`] })),
    arrange: "column",
  },
  primitives: ["build", "probe", "result"].map((id) => table(`t_${id}`, rows)),
});

const out = (tree: VNode): string => toSvgString(tree);

beforeAll(async () => {
  await loadAllRenderers();
});

describe("a layout of regions without axes", () => {
  it("reserves source content height and leaves additional room to the diagram", () => {
    const spec = {
      version: "2",
      model: { kind: "custom", domain: [0, 1], checks: [] },
      primitives: [
        { type: "code", id: "source", title: "Source", text: "a = read()\nb = a + 1\nreturn b" },
        { type: "graph-nodes", id: "graph", nodes: [{ id: "a", label: "Input" }], edges: [] },
      ],
      layout: {
        arrange: "column",
        regions: [
          { id: "source", primitives: ["source"] },
          { id: "graph", primitives: ["graph"] },
        ],
      },
    };
    const graphTop = (height: number): string | undefined => {
      const svg = out(createSceneInstance(spec, { width: 390, height }).tree);
      expect(svg.replace(/<[^>]*>/g, "")).toContain("return b");
      return /data-key="region:graph" transform="translate\(0,([\d.]+)\)"/.exec(svg)?.[1];
    };
    const short = graphTop(400);
    expect(short).toBeDefined();
    expect(graphTop(800)).toBe(short);
  });
  it("paints every table in its own translated region, none dropped", () => {
    const svg = out(createSceneInstance(pipeline(), { width: 640, height: 400 }).tree);
    for (const id of ["build", "probe", "result"]) {
      expect(svg).toContain(`data-key="region:${id}"`);
      expect(svg).toContain(`data-id="t_${id}"`);
    }
    expect(svg.match(/transform="translate\(0,\d+\)"/g)).toHaveLength(3);
    expect(svg).not.toContain("aporia-plot");
  });

  it("sizes each table to its region, so a table that does not fit says how many rows it lost", () => {
    const roomy = out(createSceneInstance(pipeline(), { width: 640, height: 400 }).tree);
    expect(roomy).not.toContain("data-rows-cut");
    const full = out(createSceneInstance(pipeline(ROWS), { width: 640, height: 400 }).tree);
    expect(full).toContain('data-rows-cut="3"');
  });

  it("keeps a primitive that no region lists in the first region", () => {
    const spec = pipeline() as { primitives: unknown[] };
    spec.primitives.push(table("t_extra"));
    const svg = out(createSceneInstance(spec, { width: 640, height: 400 }).tree);
    expect(svg).toContain('data-id="t_extra"');
  });
});

describe("a readout the figure drops, listed in a region", () => {
  /** The pipeline with a stepper, and a readout that only repeats the stepper's param (the control already shows it), listed beside the first table. */
  const stepped = (): Record<string, unknown> => {
    const spec = pipeline() as {
      layout: { regions: { primitives: string[] }[] };
      primitives: unknown[];
    };
    spec.primitives.push({
      type: "label-readout",
      id: "ph",
      label: "Stage",
      value: "$stage",
      corner: "top-right",
    });
    spec.layout.regions[0]?.primitives.push("ph");
    return {
      ...spec,
      interaction: [
        {
          kind: "stepper",
          id: "i-stage",
          label: "Stage of the join",
          sets: "stage",
          range: [0, 2],
          step: 1,
        },
      ],
    };
  };

  it("leaves the layout whole: the tables stay in their regions instead of the figure falling back to text", () => {
    const scene = createSceneInstance(stepped(), { width: 640, height: 400 });
    expect(scene.degradation.rung).toBe("none");
    const svg = out(scene.tree);
    for (const id of ["build", "probe", "result"]) expect(svg).toContain(`data-id="t_${id}"`);
    expect(svg).not.toContain("Stage =");
  });

  it("still names an id the figure never had", () => {
    const spec = stepped() as { layout: { regions: { primitives: string[] }[] } };
    spec.layout.regions[1]?.primitives.push("nothing");
    const scene = createSceneInstance(spec, { width: 640, height: 400 });
    expect(scene.degradation.reasons.join(" ")).toContain(
      "region 'probe' lists 'nothing', which is not a primitive",
    );
  });
});
