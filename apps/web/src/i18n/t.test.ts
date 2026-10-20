import { describe, expect, it } from "vitest";

import { en } from "./en";
import { es } from "./es";
import { createTranslator, interpolate, t } from "./t";

describe("interpolate", () => {
  it("replaces named tokens with params", () => {
    expect(interpolate("Fig. {n} · {title}", { n: 3, title: "Weights" })).toBe("Fig. 3 · Weights");
  });

  it("keeps unknown tokens visible", () => {
    expect(interpolate("Hello {name}")).toBe("Hello {name}");
  });
});

describe("translators", () => {
  it("defaults to English", () => {
    expect(t("first.placeholder")).toBe("What do you really want to understand?");
  });

  it("serves English when asked", () => {
    expect(createTranslator("en")("first.placeholder")).toBe(
      "What do you really want to understand?",
    );
  });

  it("serves Spanish when asked", () => {
    expect(createTranslator("es")("first.placeholder")).toBe(es["first.placeholder"]);
    expect(es["first.placeholder"]).toBe("¿Qué quieres entender de verdad?");
  });

  it("keeps both catalogs with identical keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });
});
