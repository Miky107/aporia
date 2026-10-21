import { describe, expect, it } from "vitest";
import { echoedSteps, soundTerms, termKey } from "./echo.js";

const PROBLEM =
  "A store sells to two branches a 2×3 matrix of sales, [[2,3,1],[4,0,5]], times the price vector [3,4,2]. Write the resulting vector.";
const RIGHT =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=22. Resultado (20, 22)";
const WRONG =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)";

describe("termKey", () => {
  it("ignores spacing, accents, case and the choice of multiplication sign", () => {
    expect(termKey("0 · 4")).toBe("0*4");
    expect(termKey("0×4")).toBe(termKey("0*4"));
    expect(termKey("1,5 ÷ 3")).toBe("1.5/3");
  });
});

describe("soundTerms", () => {
  it("takes the terms of every step that holds", () => {
    const terms = soundTerms(RIGHT, PROBLEM);
    for (const term of ["3*4", "1*2", "4*3", "0*4", "5*2", "6+12", "12+2", "12+0", "0+10"])
      expect(terms).toContain(term);
    expect(terms).not.toContain("2*3");
  });
  it("never invents a sum across a product", () => {
    const terms = soundTerms(RIGHT, PROBLEM);
    expect(terms).not.toContain("3+3");
    expect(terms).not.toContain("4+1");
    expect(soundTerms("1+2*3=7", "x")).toEqual(["2*3"]);
  });
  it("leaves out the terms of a step that is wrong, and those the problem states itself", () => {
    expect(soundTerms(WRONG, PROBLEM)).not.toContain("0*4");
    expect(soundTerms("Para 2×3 tengo 6=6", "Una matriz 2×3 de ventas")).not.toContain("2*3");
  });
});

describe("echoedSteps", () => {
  it("finds a reply that questions a step of a right result: the live probe", () => {
    const probe =
      "En la sucursal 2 escribiste 0·4 y lo sumaste como 0. ¿Qué implica ese cero en el resultado?";
    expect(echoedSteps(RIGHT, PROBLEM, probe)).toEqual(["0*4"]);
  });
  it("finds a quoted sum as written with other spacing", () => {
    expect(echoedSteps(RIGHT, PROBLEM, "Sumaste 12 + 0 + 10 y seguiste.")).toContain("12+0");
  });
  it("lets a reply move on, and one that asks about the step it was given", () => {
    expect(
      echoedSteps(
        RIGHT,
        PROBLEM,
        "Calculaste cada sucursal por separado. ¿Y si hubiera cuatro sucursales?",
      ),
    ).toEqual([]);
    expect(
      echoedSteps(WRONG, PROBLEM, "¿Qué hiciste en 4·3+0·4+5·2=12+0+10?", "4·3+0·4+5·2=12+0+10=21"),
    ).toEqual([]);
  });
  it("does not read a term inside a longer number", () => {
    expect(echoedSteps("1·2=2", "x", "con 11·2 o 1·25")).toEqual([]);
    expect(echoedSteps("1·2=2", "x", "con 1·2")).toEqual(["1*2"]);
  });
});
