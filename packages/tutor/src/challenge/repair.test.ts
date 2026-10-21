import { describe, expect, it } from "vitest";
import { REPAIR_HINTS, repairReasons } from "./repair.js";

describe("repairReasons", () => {
  it("states each rejection code with what to change", () => {
    const text = repairReasons({ problem: "x", reasons: ["novelty.overlap", "leak.value"] });
    expect(text).toContain(`- novelty.overlap: ${REPAIR_HINTS["novelty.overlap"] ?? ""}`);
    expect(text).toContain("- leak.value:");
  });
  it("passes an unknown code through with a generic ask", () => {
    expect(repairReasons({ problem: "x", reasons: ["mystery.code"] })).toContain(
      "- mystery.code: fix it",
    );
  });
});
