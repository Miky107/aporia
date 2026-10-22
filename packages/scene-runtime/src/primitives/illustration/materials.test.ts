import { describe, expect, it } from "vitest";
import { color } from "../shared/tones.js";
import { lookOf, textLook } from "./materials.js";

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
});
