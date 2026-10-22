import { describe, expect, it } from "vitest";
import {
  baseLanguage,
  isLocaleTag,
  needsTranslation,
  placeholdersOf,
  translateRequest,
  translationProblems,
} from "./localization.js";

const CATALOG = { "w.greet": "Hello {name}", "w.plain": "Plain text" } as const;

describe("locale tags", () => {
  it("accepts BCP-47 tags and refuses anything else", () => {
    expect(isLocaleTag("es-MX")).toBe(true);
    expect(isLocaleTag("ja")).toBe(true);
    expect(isLocaleTag("not a tag")).toBe(false);
    expect(isLocaleTag("")).toBe(false);
  });

  it("reads the base language and needs a translation only outside English", () => {
    expect(baseLanguage("es-MX")).toBe("es");
    expect(needsTranslation("en-GB")).toBe(false);
    expect(needsTranslation("es-MX")).toBe(true);
  });
});

describe("placeholders", () => {
  it("lists each placeholder once, sorted", () => {
    expect(placeholdersOf("{b} and {a} and {a}")).toEqual(["a", "b"]);
    expect(placeholdersOf("no placeholders")).toEqual([]);
  });
});

describe("translation requests", () => {
  it("names the locale, carries the catalog and asks for one aporia_project call", () => {
    const request = translateRequest("es-MX", CATALOG);
    expect(request.locale).toBe("es-MX");
    expect(request.catalog).toEqual(CATALOG);
    expect(request.instructions).toContain("aporia_project");
    expect(request.instructions).toContain("{placeholder}");
  });
});

describe("translation problems", () => {
  it("accepts a translation that keeps every key and placeholder", () => {
    expect(translationProblems({ "w.greet": "Hola {name}", "w.plain": "Texto" }, CATALOG)).toEqual(
      [],
    );
  });

  it("refuses unknown keys, lost placeholders and added placeholders", () => {
    const problems = translationProblems(
      { "w.nope": "x", "w.greet": "Hola", "w.plain": "Texto {name}" },
      CATALOG,
    );
    expect(problems).toHaveLength(3);
    expect(problems.join("\n")).toContain('"w.nope" is not a message key');
    expect(problems.join("\n")).toContain('"w.greet" lost {name}');
    expect(problems.join("\n")).toContain('"w.plain" adds {name}');
  });

  it("refuses empty and non-string values", () => {
    expect(translationProblems({ "w.greet": "  ", "w.plain": 3 }, CATALOG)).toHaveLength(2);
  });
});
