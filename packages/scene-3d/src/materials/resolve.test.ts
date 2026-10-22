import { expect, test } from "vitest";
import {
  CSS_TOKEN,
  LIGHT_THEME,
  flatColor,
  materialName,
  resolveMaterial,
  svgPaint,
} from "./resolve.js";

test("unknown or missing material names fall back to the default", () => {
  expect(materialName("bone")).toBe("bone");
  expect(materialName("nonsense")).toBe("plastic");
  expect(materialName(undefined)).toBe("plastic");
  expect(materialName("constructor")).toBe("plastic");
});

test("a look multiplies the preset opacity and clamps the result", () => {
  const ghost = resolveMaterial("ghost", LIGHT_THEME, 0.5);
  expect(ghost.ghost).toBe(true);
  expect(ghost.opacity).toBeCloseTo(0.22 * 0.5);
  expect(ghost.transparent).toBe(true);
  expect(resolveMaterial("bone", LIGHT_THEME).transparent).toBe(false);
  expect(resolveMaterial("bone", LIGHT_THEME, 5).opacity).toBe(1);
});

test("a theme token recolours its materials, and dark mode lifts the emission", () => {
  expect(resolveMaterial("accent", { dark: false, accent: "#ff0000" }).color).toBe("#ff0000");
  const light = resolveMaterial("bone", LIGHT_THEME);
  const dark = resolveMaterial("bone", { dark: true });
  expect(dark.emissive - light.emissive).toBeCloseTo(0.03);
});

test("svgPaint uses the theme variable for token materials and the colour otherwise", () => {
  expect(svgPaint("accent", LIGHT_THEME)).toBe(
    `var(${CSS_TOKEN.accent}, ${flatColor("accent", LIGHT_THEME)})`,
  );
  expect(svgPaint("bone", LIGHT_THEME)).toBe(flatColor("bone", LIGHT_THEME));
});
