import { describe, expect, it } from "vitest";
import { gradeRange } from "./range";

describe("gradeRange with exclusive bounds and aliases", () => {
  it("supports lt and gt", () => {
    expect(gradeRange({ c: { gt: 0.1, lt: 0.9 } }, { c: 0.5 }).pass).toBe(true);
    expect(gradeRange({ c: { lt: 0.5 } }, { c: 0.5 }).pass).toBe(false);
    expect(gradeRange({ c: { gt: 0.5 } }, { c: 0.5 }).pass).toBe(false);
  });

  it("keeps min and max as inclusive aliases", () => {
    expect(gradeRange({ c: { min: 0.5, max: 0.5 } }, { c: 0.5 }).pass).toBe(true);
  });
});
