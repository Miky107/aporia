import { describe, expect, it } from "vitest";
import { previewPng } from "./png.js";
import { resolveColorMixes } from "./colors.js";

describe("portable preview colors", () => {
  it("resolves linear sRGB endpoints, intermediate shades and short hex", () => {
    expect(resolveColorMixes("color-mix(in srgb, #0f8b7a 40%, #ffffff)")).toBe("#9fd1ca");
    expect(resolveColorMixes("color-mix(in srgb, #fff 0%, #123)")).toBe("#112233");
    expect(resolveColorMixes("color-mix(in srgb, #3cc2ae 100%, #1b1f24)")).toBe("#3cc2ae");
  });
  it.each(["light", "dark"] as const)(
    "rasterizes heat cells in %s rather than black",
    async (theme) => {
      const svg = (fills: string[]) =>
        `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="20">${fills.map((fill, i) => `<rect x="${String(i * 20)}" width="20" height="20" fill="${fill}"/>`).join("")}</svg>`;
      const surface = theme === "light" ? "#ffffff" : "#1b1f24";
      const accent = theme === "light" ? "#0f8b7a" : "#3cc2ae";
      const middle = theme === "light" ? "#87c5bd" : "#2c7169";
      const mixed = [0, 50, 100].map(
        (percent) =>
          `color-mix(in srgb, var(--scene-accent, #0f8b7a) ${String(percent)}%, var(--scene-surface, #ffffff))`,
      );
      expect(await previewPng(svg(mixed), theme)).toEqual(
        await previewPng(svg([surface, middle, accent]), theme),
      );
    },
  );
});
