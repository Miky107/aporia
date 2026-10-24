import { describe, expect, it } from "vitest";
import { isLocaleTag } from "./localization.js";

describe("locale tags", () => {
  it("accepts BCP-47 tags and refuses anything else", () => {
    expect(isLocaleTag("es-MX")).toBe(true);
    expect(isLocaleTag("ja")).toBe(true);
    expect(isLocaleTag("not a tag")).toBe(false);
    expect(isLocaleTag("")).toBe(false);
  });
});
