import { describe, expect, it } from "vitest";
import { createSceneInstance } from "./scene/index.js";
import { renderScene } from "./render.js";
import { riemannSpec, withPrimitives } from "./test-fixtures.js";
import { toSvgString, type VNode } from "./vdom/index.js";

const SUM = ["0.21875", "0.219", "0.22"];
const PARAMS = { n: 4 };
const HIDDEN = { maskDerived: true, params: PARAMS };

/** Every text node of the figure, in document order. */
const texts = (node: VNode | string): string[] =>
  typeof node === "string" ? [node] : node.children.flatMap((child) => texts(child));

const everythingShown = (result: ReturnType<typeof renderScene>): string =>
  [result.a11yText, ...texts(result.tree), JSON.stringify(result.derived)].join("\n");

const prediction = (value: number): Record<string, unknown> => ({
  type: "prediction-overlay",
  id: "pred",
  value,
  compareTo: "r.value",
  on: "ax",
});

describe("masking derived values before the prediction", () => {
  it("paints the rectangles but tells no sum in the description, the alt text or any painted text", () => {
    const result = renderScene(riemannSpec(), HIDDEN);
    expect(toSvgString(result.tree).match(/<rect/g)?.length).toBeGreaterThanOrEqual(5);
    expect(result.a11yText).toContain("with 4 rectangles, value ?");
    expect(texts(result.tree)).toContain("sum = ?");
    for (const sum of SUM) expect(everythingShown(result)).not.toContain(sum);
    expect(result.derived["r"]).toBeUndefined();
  });

  it("tells the sum once the prediction is revealed", () => {
    const result = renderScene(riemannSpec(), { ...HIDDEN, revealed: ["prediction"] });
    expect(result.a11yText).toContain("value 0.219");
    expect(texts(result.tree)).toContain("sum = 0.22");
    expect(result.derived["r"]?.["value"]).toBeCloseTo(0.21875, 10);
  });

  it("does not mask unless asked to", () => {
    expect(renderScene(riemannSpec(), { params: PARAMS }).a11yText).toContain("value 0.219");
  });
});

describe("what masking leaves alone or withholds whole", () => {
  it("keeps a readout of a param readable, since it is not a derived value", () => {
    const spec = withPrimitives(riemannSpec(), {
      type: "label-readout",
      id: "pure",
      label: "share",
      value: "$n / 8",
      corner: "top-left",
    });
    expect(texts(renderScene(spec, HIDDEN).tree)).toContain("share = 0.50");
  });

  it("still withholds a whole primitive whose visual is the answer", () => {
    const gated = riemannSpec();
    const spec = {
      ...gated,
      primitives: gated.primitives.map((p) =>
        p.id === "sum" ? { ...p, revealAfter: "prediction" } : p,
      ),
    };
    expect(texts(renderScene(spec, HIDDEN).tree).join(" ")).not.toContain("sum =");
  });
});

describe("masking verdicts, live instances and messages", () => {
  it("masks a verdict and its truth through the same path", () => {
    const spec = withPrimitives(riemannSpec(), prediction(0.5));
    const before = renderScene(spec, HIDDEN);
    expect(before.a11yText).toContain("Your prediction 0.5 against r.value (?): ?");
    expect(everythingShown(before)).not.toMatch(/differs|matches|0\.22|0\.219/);
    const after = renderScene(spec, { ...HIDDEN, revealed: ["prediction"] });
    expect(after.a11yText).toContain("differs");
    expect(texts(after.tree).join(" ")).toContain("differs");
  });

  it("flips on reveal in a live instance, and back when the stages are taken away", () => {
    const instance = createSceneInstance(withPrimitives(riemannSpec(), prediction(0.5)), HIDDEN);
    expect(instance.a11yText).not.toContain("0.219");
    instance.reveal(["prediction"]);
    expect(instance.a11yText).toContain("value 0.219");
    expect(texts(instance.tree)).toContain("sum = 0.22");
    instance.reveal([]);
    expect(instance.a11yText).not.toContain("0.219");
    expect(instance.derived["r"]).toBeUndefined();
  });

  it("writes the hidden mark from the host's translation", () => {
    const result = renderScene(riemannSpec(), { ...HIDDEN, messages: { "describe.hidden": "¿?" } });
    expect(result.a11yText).toContain("value ¿?");
    expect(texts(result.tree)).toContain("sum = ¿?");
  });
});
