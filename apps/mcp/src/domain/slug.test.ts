import { describe, expect, it } from "vitest";
import { conceptKey, isSlug, slugify, uniqueSlug } from "./slug.js";

describe("slugify", () => {
  it("folds accents and joins words", () => {
    expect(slugify("Café Niño, ¡hola!")).toBe("cafe-nino-hola");
  });
  it("never returns an empty slug", () => {
    expect(slugify("¿??")).toBe("project");
  });
  it("caps the length without a trailing hyphen", () => {
    expect(slugify("a".repeat(47) + " bcd").length).toBeLessThanOrEqual(48);
    expect(slugify("a".repeat(47) + " bcd").endsWith("-")).toBe(false);
  });
});

describe("uniqueSlug", () => {
  it("suffixes taken slugs", () => {
    expect(uniqueSlug("Ohm", new Set(["ohm", "ohm-2"]))).toBe("ohm-3");
    expect(uniqueSlug("Ohm", new Set())).toBe("ohm");
  });
});

describe("conceptKey and isSlug", () => {
  it("normalises concept names", () => {
    expect(conceptKey("  Ley de  Ohm ")).toBe("ley de ohm");
  });
  it("accepts only safe slugs", () => {
    expect(isSlug("ley-de-ohm")).toBe(true);
    expect(isSlug("../etc")).toBe(false);
    expect(isSlug("A")).toBe(false);
  });
});
