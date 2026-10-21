import type { SceneSpec } from "@aporia/core";
import { describe, expect, it } from "vitest";
import { createContext } from "../../context.js";
import { degradationChain } from "../../degrade/fallback.js";
import { RenderError, type Props } from "../../props/read.js";
import { renderScene } from "../../render.js";
import { loadedRenderers } from "../../renderers.js";
import { riemannSpec, withPrimitives } from "../../test-fixtures.js";
import { h, toSvgString, type VNode } from "../../vdom/index.js";
import { outOfBounds } from "../text-structure.harness.js";
import type { PrimitiveDef, RenderCtx } from "../types.js";
import { flowX, flowY, type FieldKind } from "./flow.js";
import { particleFlow } from "./index.js";

const W = 480;
const H = 220;
const model: SceneSpec["model"] = { kind: "dataset", data: { x: [0], y: [0] }, checks: [] };
const axes: Props = { type: "axes", id: "ax", x: { range: [-2, 2] }, y: { range: [-2, 2] } };
const flow: Props = {
  type: "particle-flow",
  id: "pf",
  on: "ax",
  field: "rotation",
  count: 200,
  seed: 1,
};

const ctxFor = (reducedMotion: boolean): RenderCtx =>
  createContext({ model, props: [axes, flow], params: {}, width: W, height: H, reducedMotion });

/** Renders the primitive for `target` over the axes, as a standalone svg. */
function paint(target: Props, reducedMotion = false): { nodes: VNode[]; svg: string } {
  const nodes = particleFlow.render(target, ctxFor(reducedMotion));
  return {
    nodes,
    svg: toSvgString(
      h(
        "svg",
        {
          xmlns: "http://www.w3.org/2000/svg",
          width: W,
          height: H,
          viewBox: `0 0 ${String(W)} ${String(H)}`,
        },
        nodes,
      ),
    ),
  };
}

/** The particle group of a render: a trail path (when motion is allowed) and one dot per particle. */
function group(nodes: readonly VNode[]): VNode {
  const first = nodes[0];
  if (!first) throw new Error("particle-flow rendered no group");
  return first;
}

const childrenOf = (nodes: readonly VNode[], tag: string): VNode[] =>
  group(nodes).children.filter(
    (child): child is VNode => typeof child !== "string" && child.tag === tag,
  );

const dots = (nodes: readonly VNode[]): VNode[] => childrenOf(nodes, "circle");
const centers = (nodes: readonly VNode[]): string[] =>
  dots(nodes).map((d) => `${String(d.attrs["cx"])},${String(d.attrs["cy"])}`);
const circleCount = (svg: string): number => svg.split("<circle").length - 1;

const failing = (): never => {
  throw new Error("boom");
};

/** The catalog renderer with its render replaced by one that throws. */
function brokenParticleFlow(): PrimitiveDef {
  const def = loadedRenderers()["particle-flow"];
  if (!def) throw new Error("renderer particle-flow is not loaded");
  return { ...def, render: failing };
}

describe("particle-flow rendering", () => {
  it("matches the golden", async () => {
    await expect(paint(flow).svg).toMatchFileSnapshot("__golden__/particle-flow.svg");
  });

  it("draws the default count of 200 when count is omitted", () => {
    const withoutCount: Props = {
      type: "particle-flow",
      id: "pf",
      on: "ax",
      field: "rotation",
      seed: 1,
    };
    expect(dots(paint(withoutCount).nodes)).toHaveLength(200);
    expect(particleFlow.derive(withoutCount, ctxFor(false))).toEqual({ count: 200 });
  });

  it("accepts the cap of 2000 and draws every particle", () => {
    expect(dots(paint({ ...flow, count: 2000 }).nodes)).toHaveLength(2000);
    expect(particleFlow.derive({ ...flow, count: 2000 }, ctxFor(false))).toEqual({ count: 2000 });
  });

  it("rejects counts above the cap, below one or not integral with a RenderError", () => {
    for (const count of [2001, 0, -3, 1.5, "$n"]) {
      expect(() => paint({ ...flow, count })).toThrow(RenderError);
      expect(() => particleFlow.derive({ ...flow, count }, ctxFor(false))).toThrow(RenderError);
    }
  });

  it("rejects a non-finite strength with a RenderError", () => {
    expect(() => paint({ ...flow, strength: "$s" })).toThrow(RenderError);
  });

  it("is deterministic for a seed and changes with the seed", () => {
    expect(paint(flow).svg).toBe(paint({ ...flow }).svg);
    expect(paint({ ...flow, seed: 2 }).svg).not.toBe(paint(flow).svg);
  });

  it("keeps every particle and trail inside the drawing area", () => {
    const { nodes } = paint(flow);
    expect(nodes.flatMap((node) => outOfBounds(node, W, H))).toEqual([]);
  });

  it("reduced motion keeps the dots at their seeds with no trails", () => {
    const moving = paint(flow);
    const still = paint(flow, true);
    expect(childrenOf(moving.nodes, "path")).toHaveLength(1);
    expect(childrenOf(still.nodes, "path")).toEqual([]);
    expect(centers(still.nodes)).toEqual(centers(moving.nodes));
  });

  it("describes the count, the field and whether the particles move", () => {
    const ctx = ctxFor(false);
    expect(particleFlow.describe(flow, particleFlow.derive(flow, ctx), ctx)).toBe(
      "200 particles in a rotation field, moving",
    );
    const still = ctxFor(true);
    expect(particleFlow.describe(flow, particleFlow.derive(flow, still), still)).toBe(
      "200 particles in a rotation field, static",
    );
  });

  it("fills the dots with the tone prop", () => {
    expect(dots(paint({ ...flow, tone: "tension" }).nodes)[0]?.attrs["fill"]).toBe(
      "var(--scene-tension, #d85a3a)",
    );
  });
});

describe("particle-flow field", () => {
  it("the field is a pure total function of x, y and strength", () => {
    const kinds: readonly FieldKind[] = ["rotation", "uniform"];
    const strengths = [0, 1, -0.75];
    const samples = [-2, -0.5, 0, 1.25, 2].flatMap((x) =>
      [-2, 0, 0.5, 2].map((y) => [x, y] as const),
    );
    for (const kind of kinds) {
      for (const strength of strengths) {
        for (const [x, y] of samples) {
          expect(Number.isFinite(flowX(kind, y, strength))).toBe(true);
          expect(Number.isFinite(flowY(kind, x, strength))).toBe(true);
        }
      }
    }
    expect(flowX("rotation", 1, 1)).toBe(-1);
    expect(flowY("rotation", 1, 1)).toBe(1);
    expect(flowX("rotation", 0, 3)).toBeCloseTo(0);
    expect(flowX("uniform", 2, 0.5)).toBe(0.5);
    expect(flowY("uniform", 2, 0.5)).toBe(0);
  });
});

describe("particle-flow binding and degradation", () => {
  it("binds count through a $param in renderScene", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "particle-flow",
      id: "pf",
      on: "ax",
      count: "$n",
      seed: 3,
    });
    const drawn = renderScene(spec, { params: { n: 50 } });
    const plain = renderScene(riemannSpec(), { params: { n: 50 } });
    expect(drawn.degradation.rung).toBe("none");
    expect(circleCount(toSvgString(drawn.tree)) - circleCount(toSvgString(plain.tree))).toBe(50);
  });

  it("a count that is not a number degrades the scene to a table", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "particle-flow",
      id: "pf",
      on: "ax",
      count: "many",
    });
    const result = renderScene(spec, { params: { n: 4 } });
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons.join(" ")).toContain("particle-flow count");
  });

  it("an injected failing renderer falls back to the table rung, since degradesTo is null", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "particle-flow",
      id: "pf",
      on: "ax",
      count: 20,
      seed: 3,
    });
    const result = renderScene(spec, {
      params: { n: 4 },
      renderers: { "particle-flow": brokenParticleFlow() },
    });
    expect(result.degradation.rung).toBe("table");
    expect(result.degradation.reasons).toEqual(["boom"]);
  });

  it("the degradation chain of particle-flow is the primitive alone", () => {
    expect(degradationChain("particle-flow")).toEqual(["particle-flow"]);
  });
});
