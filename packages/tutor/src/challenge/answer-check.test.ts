import { describe, expect, it } from "vitest";
import { checkAnswer, readingMatches, workShown } from "./answer-check.js";
import type { AnswerKey } from "./answer-key.js";

const vector: AnswerKey = { kind: "vector", values: [20, 22], tolerance: 0, criteria: [0] };
const speed: AnswerKey = { kind: "numeric", values: [16], tolerance: 0, criteria: [0] };

const MATRIX_ANSWER =
  "Sucursal 1: 2·3+3·4+1·2=6+12+2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=22. Resultado (20, 22)";

describe("checkAnswer, vector results", () => {
  it("matches the live probe: a fully correct answer with its work and a zero term", () => {
    expect(checkAnswer(vector, MATRIX_ANSWER)).toBe("matches");
  });
  it("reads the result however it is written", () => {
    for (const written of [
      "(20, 22)",
      "[20; 22]",
      "El vector es 20 y 22",
      "result = (20,22)",
      "Resultado: 20 22",
      "→ (20 , 22)",
      "20, 22",
    ]) {
      expect(checkAnswer(vector, written)).toBe("matches");
    }
  });
  it("differs when one component is wrong, whatever the work around it says", () => {
    expect(
      checkAnswer(
        vector,
        "Sucursal 1: 2·3+3·4+1·2=20. Sucursal 2: 4·3+0·4+5·2=12+0+10=21. Resultado (20, 21)",
      ),
    ).toBe("differs");
    expect(checkAnswer(vector, "Resultado (22, 20)")).toBe("differs");
  });
  it("finds nothing when fewer numbers than components are written", () => {
    expect(checkAnswer(vector, "No sé cómo se multiplica una matriz por un vector")).toBe(
      "not_found",
    );
    expect(checkAnswer(vector, "solo la primera: 20")).toBe("not_found");
  });
});

describe("checkAnswer, one number", () => {
  it("accepts the result after a marker, at the end of a chain or alone", () => {
    expect(checkAnswer(speed, "36 / 2.25 = 16 km/h")).toBe("matches");
    expect(checkAnswer(speed, "Dividí 36 entre 2,25. La respuesta es 16.")).toBe("matches");
    expect(checkAnswer(speed, "16")).toBe("matches");
  });
  it("reads es and en decimal separators and thousand groupings", () => {
    const large: AnswerKey = { kind: "numeric", values: [1234.5], tolerance: 0, criteria: [] };
    expect(checkAnswer(large, "Total: 1.234,5")).toBe("matches");
    expect(checkAnswer(large, "Total: 1,234.5")).toBe("matches");
    expect(checkAnswer(large, "Total: 1 234,5")).toBe("matches");
    const small: AnswerKey = { kind: "numeric", values: [2.25], tolerance: 0, criteria: [] };
    expect(checkAnswer(small, "2,25 horas")).toBe("matches");
    expect(checkAnswer(small, "2.25 hours")).toBe("matches");
  });
  it("is not fooled by the numbers of the work: only the stated result counts", () => {
    expect(checkAnswer(speed, "Distancia 36 km, tiempo 2.25 h, entonces 36 / 2.25 = 15")).toBe(
      "differs",
    );
    expect(checkAnswer(speed, "Hice 36 / 2.25 y me dio 15")).toBe("differs");
  });
  it("honors the tolerance of a rounded result, and a result rounded as written", () => {
    const rounded: AnswerKey = {
      kind: "numeric",
      values: [16.6667],
      tolerance: 0.01,
      criteria: [],
    };
    expect(checkAnswer(rounded, "unos 16.7")).toBe("matches");
    expect(checkAnswer(rounded, "unos 18")).toBe("differs");
    const third: AnswerKey = { kind: "numeric", values: [1 / 3], tolerance: 0, criteria: [] };
    expect(checkAnswer(third, "1/3")).toBe("matches");
    expect(checkAnswer(third, "0.33")).toBe("matches");
    expect(checkAnswer(third, "0.5")).toBe("differs");
  });
  it("reads a negative result and a signed number after an operator", () => {
    const minus: AnswerKey = { kind: "numeric", values: [-4], tolerance: 0, criteria: [] };
    expect(checkAnswer(minus, "3 - 7 = -4")).toBe("matches");
    expect(checkAnswer(minus, "3 - 7 = 4")).toBe("differs");
    expect(checkAnswer(minus, "resultado: −4")).toBe("matches");
  });
  it("finds nothing when the attempt holds no number", () => {
    expect(checkAnswer(speed, "No sé por dónde empezar")).toBe("not_found");
  });
});

describe("checkAnswer, exact results and no key", () => {
  const exact: AnswerKey = { kind: "exact", accept: ["O(n log n)", "n log n"], criteria: [0] };
  it("confirms an accepted form and never refutes a different phrasing", () => {
    expect(checkAnswer(exact, "Es O(n log n) en el peor caso")).toBe("matches");
    expect(checkAnswer(exact, "N LOG N")).toBe("matches");
    expect(checkAnswer(exact, "quasi-lineal")).toBe("not_found");
  });
  it("reports not_checked when the problem has no key", () => {
    expect(checkAnswer(null, MATRIX_ANSWER)).toBe("not_checked");
  });
  it("never lets the key leak into the outcome", () => {
    for (const written of ["(20, 22)", "(1, 2)", "nada"])
      expect(["matches", "differs", "not_found"]).toContain(checkAnswer(vector, written));
  });
});

describe("readingMatches", () => {
  it("accepts equal values, rounding as written and a tolerance, and nothing else", () => {
    expect(readingMatches(20, { value: 20, decimals: 0 }, 0)).toBe(true);
    expect(readingMatches(2 / 3, { value: 0.67, decimals: 2 }, 0)).toBe(true);
    expect(readingMatches(100, { value: 103, decimals: 0 }, 0.05)).toBe(true);
    expect(readingMatches(20, { value: 21, decimals: 0 }, 0)).toBe(false);
  });
});

describe("workShown", () => {
  it("is true for an operation between numbers or a line of reasoning, false for a bare result", () => {
    expect(workShown(MATRIX_ANSWER)).toBe(true);
    expect(
      workShown(
        "Dividí la distancia entre el tiempo y comprobé las unidades antes de dar el resultado final de la ruta",
      ),
    ).toBe(true);
    expect(workShown("16")).toBe(false);
    expect(workShown("(20, 22)")).toBe(false);
  });
});
