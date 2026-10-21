import { describe, expect, it } from "vitest";
import { citedStep, stepHolds } from "./step-check.js";

const WORK =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)";

describe("stepHolds", () => {
  it("is true for an equality chain that is right on every side, with a label, a zero term or a unit", () => {
    expect(stepHolds("Sucursal 2: 4·3+0·4+5·2=12+0+10=22")).toBe(true);
    expect(stepHolds("0·4=0")).toBe(true);
    expect(stepHolds("36 / 2,25 = 16 km/h")).toBe(true);
    expect(stepHolds("10/3 = 3.33")).toBe(true);
    expect(stepHolds("Sucursal 1: 2·3+3·4+1·2=6+12+2=20.")).toBe(true);
  });
  it("is false for a step that is wrong, or that cannot be checked", () => {
    expect(stepHolds("4·3+0·4+5·2=12+0+10=21")).toBe(false);
    expect(stepHolds("2·3=7")).toBe(false);
    expect(stepHolds("multipliqué cada fila por el vector")).toBe(false);
    expect(stepHolds("el total es 20")).toBe(false);
    expect(stepHolds("a = b + c")).toBe(false);
  });
});

describe("citedStep", () => {
  it("passes on a literal, wrong step when the result differs", () => {
    expect(citedStep(WORK, "4·3+0·4+5·2=12+0+10=21", "differs")).toBe("4·3+0·4+5·2=12+0+10=21");
  });
  it("is null when the result matches, is not found or was not checked", () => {
    for (const check of ["matches", "not_found", "not_checked"] as const)
      expect(citedStep(WORK, "4·3+0·4+5·2=12+0+10=21", check)).toBeNull();
  });
  it("drops a quote that is not in the attempt, an empty one and a step that is right", () => {
    expect(citedStep(WORK, "4·3+0·4+5·2=99", "differs")).toBeNull();
    expect(citedStep(WORK, "   ", "differs")).toBeNull();
    expect(citedStep(WORK, null, "differs")).toBeNull();
    expect(citedStep(WORK, "2·3+3·4+1·2=6+12+2=20", "differs")).toBeNull();
  });
  it("matches the quote without regard to case, accents or spacing", () => {
    expect(citedStep("Total   es 7 + 7 = 15", "total es 7 + 7 = 15", "differs")).toBe(
      "total es 7 + 7 = 15",
    );
  });
});
