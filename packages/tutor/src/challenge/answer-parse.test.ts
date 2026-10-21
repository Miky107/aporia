import { describe, expect, it } from "vitest";
import {
  afterMarker,
  candidatesIn,
  chainResults,
  fold,
  groupsIn,
  readingsOf,
} from "./answer-parse.js";

const values = (text: string): number[][] =>
  candidatesIn(fold(text)).map((candidate) => candidate.map((reading) => reading.value));

describe("readingsOf", () => {
  it("offers both readings of an ambiguous separator, one of an unambiguous one", () => {
    expect(readingsOf("1,234").map((r) => r.value)).toEqual([1.234, 1234]);
    expect(readingsOf("1.234,5").map((r) => r.value)).toEqual([1234.5]);
    expect(readingsOf("1,234.5").map((r) => r.value)).toEqual([1234.5]);
    expect(readingsOf("2,25").map((r) => r.value)).toEqual([2.25]);
    expect(readingsOf("3/4").map((r) => r.value)).toEqual([0.75]);
    expect(readingsOf("1/0")).toEqual([]);
  });
});

describe("candidatesIn", () => {
  it("reads signs only where they are signs, and lists as separate numbers", () => {
    expect(values("3-7=-4")).toEqual([[3], [7], [-4]]);
    expect(values("(1,2,3)")).toEqual([[1], [2], [3]]);
    expect(values("x2 y 5")).toEqual([[5]]);
  });
});

describe("afterMarker and chains", () => {
  it("takes the text after the last announced result", () => {
    expect(afterMarker(fold("Total parcial 4. Resultado: 7"))).toBe(": 7");
    expect(afterMarker(fold("sin marcador"))).toBeNull();
  });
  it("reads the end of every equality chain, a period inside a number does not split", () => {
    expect(chainResults(fold("2*3+1=7=7. 4.5*2=9")).map((c) => c[0]?.value)).toEqual([7, 9]);
  });
  it("finds bracketed groups under every separator reading", () => {
    expect(groupsIn("(20, 22)").some((group) => group.length === 2)).toBe(true);
    expect(groupsIn("[20; 22]").some((group) => group.length === 2)).toBe(true);
    expect(groupsIn("(solo uno 20)")).toEqual([]);
  });
});
