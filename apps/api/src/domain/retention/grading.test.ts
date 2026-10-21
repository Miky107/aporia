import { describe, expect, it } from "vitest";
import { FSRS_GRADE } from "./fsrs.js";
import { gradeFor } from "./grading.js";

describe("gradeFor", () => {
  it("grades none as Again and partial as Hard at any certainty", () => {
    for (const certainty of ["low", "medium", "high"] as const) {
      expect(gradeFor("none", certainty)).toBe(FSRS_GRADE.again);
      expect(gradeFor("partial", certainty)).toBe(FSRS_GRADE.hard);
    }
  });

  it("grades full as Easy only when certainty is high", () => {
    expect(gradeFor("full", "high")).toBe(FSRS_GRADE.easy);
    expect(gradeFor("full", "medium")).toBe(FSRS_GRADE.good);
    expect(gradeFor("full", "low")).toBe(FSRS_GRADE.good);
  });

  it("gives unclear no grade, so the schedule does not change", () => {
    for (const certainty of ["low", "medium", "high"] as const) {
      expect(gradeFor("unclear", certainty)).toBeNull();
    }
  });
});
