// @vitest-environment jsdom
// The painted figure is an image with a text alternative, and that alternative never answers an open question.
import { describe, expect, it } from "vitest";
import { SLIDER_SUM as SPEC } from "../../../src/scenes/fixture.js";
import { loadScene2d, paintScene2d } from "./scene2d.js";

const OPTIONS = {
  localization: { locale: "en" },
  width: 400,
  height: 260,
  reducedMotion: true,
} as const;

const paint = async (options: Parameters<typeof paintScene2d>[2]) => {
  await loadScene2d(SPEC);
  return paintScene2d(document.createElement("div"), SPEC, options);
};

describe("the painted figure's text alternative", () => {
  it("is an image named by the description the instance produced", async () => {
    const scene = await paint(OPTIONS);
    const root = scene.root as Element;
    expect(root.getAttribute("role")).toBe("img");
    expect(root.getAttribute("aria-label")).toBe(scene.instance.a11yText);
    expect(root.getAttribute("aria-label")).toContain("Axes");
    expect(root.getAttribute("lang")).toBe("en");
  });

  it("masks a derived value until the reveal, in the label as in the figure", async () => {
    const hidden = await paint({ ...OPTIONS, revealed: [] });
    const shown = await paint(OPTIONS);
    const value = "2.828";
    expect((hidden.root as Element).getAttribute("aria-label")).not.toContain(value);
    expect((shown.root as Element).getAttribute("aria-label")).toContain(value);
  });
});
