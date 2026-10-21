import { describe, expect, it } from "vitest";
import { createDocumentParsers } from "./index.js";

describe("createDocumentParsers", () => {
  it("returns one parser per material kind, each reporting the same kind", () => {
    const parsers = createDocumentParsers();
    expect(Object.keys(parsers).sort()).toEqual(["code", "html", "markdown", "pdf", "text"]);
    for (const [kind, parser] of Object.entries(parsers)) {
      expect(parser.kind).toBe(kind);
    }
  });
});
