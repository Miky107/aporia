import { describe, expect, it } from "vitest";
import { fillDescribe, message, render } from "./a11y/template.js";
import { formatNumber, formatReadout } from "./format/number.js";
import { createLocale, DEFAULT_LOCALE, listOf, pluralKey, templateOf } from "./i18n/locale.js";
import { MESSAGES } from "./i18n/messages.js";

const en = DEFAULT_LOCALE;
/** A host locale with model-authored translations: the runtime never branches on the language. */
const es = createLocale("es", { "number.infinity": "infinito", "value.yes": "sí" });

describe("formatNumber", () => {
  it("uses the locale's decimal separator and caps precision", () => {
    expect(formatNumber(0.21875, en)).toBe("0.219");
    expect(formatNumber(0.21875, en, 1)).toBe("0.2");
    expect(formatNumber(0.21875, es)).toBe("0,219");
    expect(formatNumber(0.21875, es, 1)).toBe("0,2");
    expect(formatReadout(0.5, es)).toBe("0,50");
  });
  it("reads non-finite values as catalog words, translated when the host gives them", () => {
    expect(formatNumber(Number.NaN, en)).toBe("undefined");
    expect(formatNumber(Number.POSITIVE_INFINITY, en)).toBe("infinity");
    expect(formatNumber(Number.POSITIVE_INFINITY, es)).toBe("infinito");
    expect(formatNumber(Number.NEGATIVE_INFINITY, es)).toBe("negative infinity");
  });
});

describe("fillDescribe", () => {
  const scope = {
    under: "f",
    interval: [0, 1],
    derived: { value: 0.5 },
    rows: [1, 2, 3],
    on: true,
  };
  it("fills paths, indexes, lengths and ternaries", () => {
    expect(
      fillDescribe("{under} between {interval[0]} and {interval[1]}: {derived.value}", scope, en),
    ).toBe("f between 0 and 1: 0.5");
    expect(fillDescribe("{rows.length} rows", scope, en)).toBe("3 rows");
    expect(fillDescribe("{on ? 'yes' : 'no'}", scope, en)).toBe("yes");
    expect(fillDescribe("{derived.value}", scope, es)).toBe("0,5");
  });
  it("renders missing values as a dash, points as (x, y) and lists by locale", () => {
    expect(fillDescribe("{nothing}", scope, en)).toBe("—");
    expect(render({ x: 1, y: 2 }, en)).toBe("(1, 2)");
    expect(render([1, 2, 3], en)).toBe("1, 2, 3");
    expect(render(false, en)).toBe("no");
    expect(render(true, es)).toBe("sí");
    expect(listOf(createLocale("de"), ["a", "b", "c"])).toBe("a, b und c");
  });
});

describe("locale and catalog", () => {
  it("canonicalises tags and falls back to English for malformed ones", () => {
    expect(createLocale("en_us").tag).toBe("en-US");
    expect(formatNumber(0.5, createLocale("es-MX"))).toBe("0.5");
    expect(createLocale("!!").tag).toBe("en");
    expect(createLocale("  ").tag).toBe("en");
  });
  it("looks a key up in the host's translations, then English, then returns the key", () => {
    expect(templateOf(es, "value.yes")).toBe("sí");
    expect(templateOf(es, "figure.title")).toBe("Figure");
    expect(templateOf(en, "describe.nothing-like-this")).toBe("describe.nothing-like-this");
    expect(templateOf(createLocale("en", { "figure.title": 3 }), "figure.title")).toBe("Figure");
    expect(templateOf(createLocale("en", { toString: "x" }), "describe.toString")).toBe(
      "describe.toString",
    );
  });
  it("fills catalog messages and picks plural keys by the locale's rules", () => {
    expect(message("model.sentenceWithExpr", { kind: "function", expr: "x^2" }, en)).toBe(
      "Model of type function with expression x^2.",
    );
    const counted = createLocale("en", { "unit.items.one": "{count} item" });
    expect(pluralKey(counted, "unit.items", 1)).toBe("unit.items.one");
    expect(pluralKey(counted, "unit.items", 2)).toBe("unit.items.other");
  });
  it("holds one English template per primitive contract and nothing but strings", () => {
    expect(MESSAGES["describe.curve"]).toMatch(/\{/);
    expect(Object.values(MESSAGES).every((v) => typeof v === "string" && v.length > 0)).toBe(true);
    expect(Object.isFrozen(MESSAGES)).toBe(true);
  });
});
