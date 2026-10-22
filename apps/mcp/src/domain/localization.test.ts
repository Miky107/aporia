import { describe, expect, it } from "vitest";
import { baseLanguage, catalogProblems, isLocaleTag, placeholdersOf } from "./localization.js";

const CATALOG = { "w.greet": "Hello {name}", "w.plain": "Plain text" } as const;

describe("locale tags", () => {
  it("accepts BCP-47 tags and refuses anything else", () => {
    expect(isLocaleTag("es-MX")).toBe(true);
    expect(isLocaleTag("ja")).toBe(true);
    expect(isLocaleTag("not a tag")).toBe(false);
    expect(isLocaleTag("")).toBe(false);
  });

  it("reads the base language", () => {
    expect(baseLanguage("es-MX")).toBe("es");
    expect(baseLanguage("en-GB")).toBe("en");
  });
});

describe("placeholders", () => {
  it("lists each placeholder once, sorted, dotted and indexed ones included", () => {
    expect(placeholdersOf("{b} and {a} and {a}")).toEqual(["a", "b"]);
    expect(placeholdersOf("{nodes.length} from {range[0]}")).toEqual(["nodes.length", "range[0]"]);
    expect(placeholdersOf("no placeholders")).toEqual([]);
  });
});

describe("catalog problems", () => {
  it("accepts a translation that keeps every key and placeholder", () => {
    expect(catalogProblems({ "w.greet": "Hola {name}", "w.plain": "Texto" }, CATALOG)).toEqual([]);
  });

  it("names a lost or added placeholder and an unknown key", () => {
    const problems = catalogProblems({ "w.greet": "Hola {nombre}", "w.other": "x" }, CATALOG);
    expect(problems).toEqual([
      '"w.greet" lost {name}',
      '"w.greet" adds {nombre}, which the English text does not have',
      '"w.other" is not a key of the English catalog',
    ]);
  });

  it("refuses empty and non-string values", () => {
    expect(catalogProblems({ "w.greet": "  ", "w.plain": 3 }, CATALOG)).toHaveLength(2);
  });
});
