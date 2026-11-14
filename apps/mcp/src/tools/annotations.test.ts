import { describe, expect, it } from "vitest";
import { TOOL } from "../shared/types.js";
import { annotationsOf } from "./annotations.js";

describe("tool annotations", () => {
  it("cover every tool, all local and none destructive", () => {
    for (const name of Object.values(TOOL)) {
      const row = annotationsOf(name);
      expect(row.openWorldHint).toBe(false);
      expect(row.destructiveHint === true).toBe(false);
    }
  });

  it("refuse a tool without a row", () => {
    expect(() => annotationsOf("aporia_unknown")).toThrow(/no annotations row/);
  });
});
