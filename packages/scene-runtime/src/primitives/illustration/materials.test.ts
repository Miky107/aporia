import { describe, expect, it } from "vitest";
import { ACCENT_SOFT, SURFACE, color } from "../shared/tones.js";
import { toSvgString } from "../../vdom/index.js";
import { lookOf, materialDefs, textLook } from "./materials.js";

describe("illustration semantic paints", () => {
  it.each(["accent", "tension"] as const)(
    "uses the theme-aware %s paint for text and outlines",
    (material) => {
      expect(textLook(material).fill).toBe(color(material));
      expect(lookOf({ material, filled: false, prefix: "p", strokeWidth: 2 }).stroke).toBe(
        color(material),
      );
    },
  );
  it("preserves physical-material shading and paper label contrast", () => {
    expect(textLook("paper").fill).toBe("var(--scene-mat-paper-hi, #ffffff)");
    expect(textLook("bone").fill).toContain("--scene-mat-bone-edge");
    expect(lookOf({ material: "bone", filled: true, prefix: "p", strokeWidth: 2 }).fill).toBe(
      "url(#p-mat-bone)",
    );
  });
  it.each([
    ["accent", ACCENT_SOFT],
    ["tension", "var(--scene-tension-soft, #fbe7e0)"],
    ["muted", SURFACE],
  ] as const)("paints %s fills flat without a shadow", (material, fill) => {
    const look = lookOf({ material, filled: true, prefix: "p", strokeWidth: 0.75 });
    expect(look.fill).toBe(fill);
    expect(look["stroke-width"]).toBe(0.75);
    expect(look.filter).toBeUndefined();
  });
  it("omits physical lighting definitions for semantic-only drawings", () => {
    const svg = toSvgString(materialDefs("p", new Set(["accent", "tension", "muted"])));
    expect(svg).not.toContain("linearGradient");
    expect(svg).not.toContain("feDropShadow");
    const physical = toSvgString(materialDefs("p", new Set(["bone", "accent"])));
    expect(physical).toContain('id="p-mat-bone"');
    expect(physical).toContain("feDropShadow");
    expect(physical).not.toContain('id="p-mat-accent"');
  });
});
