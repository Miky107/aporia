import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { argumentScene, springScene, textScene } from "../__fixtures__/scenes.js";
import { riemannSpec, sineSpec } from "../__fixtures__/specs.js";
import { renderScene } from "../render.js";
import { applyPatch, toSvgString, type VNode } from "../vdom/index.js";
import { createSceneInstance, type SceneInstance } from "./index.js";

const svg = (tree: VNode): string => toSvgString(tree);
const keyed = (tree: VNode, key: string): unknown =>
  tree.children.find(
    (c) => typeof c !== "string" && (c.attrs["data-key"] === key || c.attrs["data-id"] === key),
  );

/** What a render exposes, for comparing an updated instance with a fresh render. */
const observable = (
  r: Pick<SceneInstance, "tree" | "derived" | "a11yText" | "live" | "degradation">,
): unknown => ({
  svg: svg(r.tree),
  derived: r.derived,
  a11y: r.a11yText,
  live: r.live,
  degradation: r.degradation,
});

const FIXTURES: readonly {
  name: string;
  spec: () => unknown;
  params: fc.Arbitrary<Record<string, number>>;
}[] = [
  {
    name: "riemann",
    spec: riemannSpec,
    params: fc.record({ n: fc.integer({ min: 1, max: 64 }) }, { requiredKeys: [] }),
  },
  {
    name: "sine",
    spec: sineSpec,
    params: fc.record({ x0: fc.double({ min: 0, max: 6.28, noNaN: true }) }, { requiredKeys: [] }),
  },
  {
    name: "spring (simulation, derived, two frames)",
    spec: springScene,
    params: fc.record(
      {
        k: fc.double({ min: 0.5, max: 4, noNaN: true }),
        t: fc.double({ min: 0, max: 6, noNaN: true }),
      },
      { requiredKeys: [] },
    ),
  },
];

describe("incremental update equals a full render", () => {
  for (const { name, spec, params } of FIXTURES) {
    it(`${name}: random parameter sequences`, () => {
      fc.assert(
        fc.property(
          fc.array(params, { minLength: 1, maxLength: 8 }),
          fc.boolean(),
          (sequence, revealed) => {
            const instance = createSceneInstance(spec());
            if (revealed) instance.reveal(["prediction"]);
            let shown = instance.tree;
            for (const partial of sequence) {
              const patches = instance.setParams(partial);
              shown = applyPatch(shown, patches);
              const full = renderScene(spec(), {
                params: instance.params,
                revealed: revealed ? ["prediction"] : [],
              });
              expect(observable(instance)).toEqual(observable(full));
              expect(svg(shown)).toBe(svg(full.tree));
            }
          },
        ),
        { numRuns: 40 },
      );
    });
  }
});

describe("locality", () => {
  it("a param nobody reads changes nothing", () => {
    const instance = createSceneInstance(sineSpec());
    const before = instance.tree;
    expect(instance.setParams({ unrelated: 3 })).toEqual([]);
    expect(instance.tree).toBe(before);
  });

  it("moving the readout's param keeps the curve and the axes as they were", () => {
    const instance = createSceneInstance(sineSpec(), { params: { x0: 1 } });
    const [axes, curve] = [keyed(instance.tree, "ax"), keyed(instance.tree, "f")];
    const patches = instance.setParams({ x0: 2 });
    expect(keyed(instance.tree, "ax")).toBe(axes);
    expect(keyed(instance.tree, "f")).toBe(curve);
    expect(patches.length).toBeGreaterThan(0);
    expect(patches.length).toBeLessThan(12);
  });

  it("a model param recomputes the readers of the model, not structure primitives", () => {
    const instance = createSceneInstance(springScene());
    const axes = keyed(instance.tree, "region:left");
    instance.setParams({ k: 2 });
    expect(keyed(instance.tree, "region:left")).not.toBe(axes);
    expect(instance.derived["model"]).toMatchObject({ omega: Math.sqrt(2) });
  });

  it("a scene without axes or params repaints nothing", () => {
    const instance = createSceneInstance(argumentScene());
    const before = instance.tree;
    expect(instance.setParams({ anything: 1 })).toEqual([]);
    expect(instance.tree).toBe(before);
  });
});

describe("multi-frame layout", () => {
  it("places each axes in its own translated, separately clipped region", () => {
    const out = svg(createSceneInstance(springScene()).tree);
    expect(out).toContain('data-key="region:left"');
    expect(out).toContain('data-key="region:right"');
    expect(out).toContain('id="aporia-plot"');
    expect(out).toContain('id="aporia-plot-right"');
    expect(out.match(/transform="translate/g)).toHaveLength(2);
  });
});

describe("simulation", () => {
  it("is deterministic and reads sim.x at the time param", () => {
    const run = (): number => {
      const i = createSceneInstance(springScene(), { params: { t: 3 } });
      return (i.derived["pos"] as { value: number }).value;
    };
    expect(run()).toBe(run());
    expect(run()).toBeCloseTo(Math.cos(3), 3);
  });

  it("recomputes the trajectory only when a model param changes", () => {
    const instance = createSceneInstance(springScene());
    instance.setParams({ t: 1 });
    const at1 = (instance.derived["pos"] as { value: number }).value;
    instance.setParams({ k: 4 });
    instance.setParams({ t: 1 });
    expect((instance.derived["pos"] as { value: number }).value).not.toBeCloseTo(at1, 3);
  });
});

describe("reveal gating", () => {
  it("withholds a gated readout (nodes, sentence, derived) until its stage passes", () => {
    const instance = createSceneInstance(springScene());
    expect(svg(instance.tree)).not.toContain('data-key="per"');
    expect(instance.derived["per"]).toBeUndefined();
    expect(instance.a11yText).not.toContain("periodo");
    const patches = instance.reveal(["prediction"]);
    expect(patches.length).toBeGreaterThan(0);
    expect(svg(instance.tree)).toContain("periodo");
    expect(instance.derived["per"]).toBeDefined();
  });

  it("an answer implies the prediction", () => {
    expect(svg(createSceneInstance(springScene(), { revealed: ["answer"] }).tree)).toContain(
      "periodo",
    );
  });
});

describe("interactions", () => {
  it("emits an evidence event and patches the tree", () => {
    const events: unknown[] = [];
    const instance = createSceneInstance(springScene(), {
      momentId: "m1",
      now: () => 42,
      onEvidence: (e) => events.push(e),
    });
    const { event, patches } = instance.interact("t-slider", 2.5);
    expect(event).toMatchObject({
      momentId: "m1",
      interactionId: "t-slider",
      kind: "slider",
      value: 2.5,
      atMs: 42,
    });
    expect(events).toEqual([event]);
    expect(patches.length).toBeGreaterThan(0);
    expect(instance.params["t"]).toBe(2.5);
  });

  it("keeps the legacy control working as one slider named control", () => {
    const instance = createSceneInstance(sineSpec());
    const { event } = instance.interact("control", 1.5);
    expect(event.interactionId).toBe("control");
    expect(instance.params["x0"]).toBe(1.5);
  });

  it("rejects an unknown interaction", () => {
    expect(() => createSceneInstance(sineSpec()).interact("nope", 1)).toThrow();
  });
});

describe("non-STEM scenes work without axes", () => {
  it.each([
    ["argument", argumentScene],
    ["text", textScene],
  ])("%s scene renders at the top rung", (_name, spec) => {
    const instance = createSceneInstance(spec());
    expect(instance.degradation.rung).toBe("none");
    expect(instance.a11yText.length).toBeGreaterThan(20);
    expect(svg(instance.tree)).not.toContain("NaN");
  });
});

describe("degradation and lifecycle", () => {
  it("checks a declared $param and a derived value, which the split keeps outside the core model", () => {
    const withChecks = (checks: unknown[]): unknown => {
      const spec = springScene() as { model: Record<string, unknown> };
      return { ...spec, model: { ...spec.model, checks } };
    };
    expect(
      createSceneInstance(withChecks([{ invariant: "$omega > 0" }, { invariant: "$k <= 4" }]))
        .degradation.rung,
    ).toBe("none");
    expect(createSceneInstance(withChecks([{ invariant: "$k > 1" }])).degradation.rung).not.toBe(
      "none",
    );
  });

  it("reads a derived value that names another derived value as a $param", () => {
    const spec = springScene() as { model: Record<string, unknown>; primitives: unknown[] };
    const chained = {
      ...spec,
      model: {
        ...spec.model,
        derived: { omega: "sqrt($k)", period: "2 * 3.14159265 / omega", double: "2 * $omega" },
      },
      primitives: [
        ...spec.primitives,
        { type: "label-readout", id: "dbl", value: "$double", label: "2w", corner: "bottom-left" },
      ],
    };
    const instance = createSceneInstance(chained, { params: { k: 4 } });
    expect(instance.degradation.rung).toBe("none");
    expect(svg(instance.tree)).toContain("4");
  });

  it("an invalid spec keeps answering updates through the ladder", () => {
    const instance = createSceneInstance({ nonsense: true });
    expect(instance.degradation.rung).toBe("text");
    expect(() => instance.setParams({ a: 1 })).not.toThrow();
  });

  it("a failing primitive degrades, and dispose turns updates into no-ops", () => {
    const instance = createSceneInstance(sineSpec(), {
      renderers: {
        curve: {
          phase: 1,
          render: () => {
            throw new Error("boom");
          },
          derive: () => ({}),
          describe: () => "",
        },
      },
    });
    expect(instance.degradation.rung).not.toBe("none");
    instance.dispose();
    expect(instance.setParams({ x0: 2 })).toEqual([]);
  });
});
