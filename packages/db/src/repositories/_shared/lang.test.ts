import { describe, expect, it } from "vitest";
import { assertLangTag, isLangTag } from "./lang";

describe("isLangTag", () => {
  it.each(["en", "es", "es-MX", "zh-Hant-TW", "pt-BR-x-private", "de-1996"])(
    "accepts %s",
    (tag) => {
      expect(isLangTag(tag)).toBe(true);
    },
  );

  it.each([
    ["uppercase language", "EN"],
    ["single letter", "e"],
    ["four-letter language", "engl"],
    ["underscore separator", "en_US"],
    ["empty string", ""],
    ["trailing separator", "en-"],
    ["empty subtag", "en--MX"],
    ["subtag over eight characters", "en-abcdefghi"],
    ["over the 35-character cap", `en-${"abcdefgh-".repeat(4)}`],
  ])("rejects %s", (_label, tag) => {
    expect(isLangTag(tag)).toBe(false);
  });
});

describe("assertLangTag", () => {
  it("returns a valid tag unchanged", () => {
    expect(assertLangTag("es-MX")).toBe("es-MX");
  });

  it("throws a RangeError for an invalid tag", () => {
    expect(() => assertLangTag("EN")).toThrow(RangeError);
  });
});
