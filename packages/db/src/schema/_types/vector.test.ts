import { describe, expect, it } from "vitest";
import {
  EMBEDDING_DIMENSIONS,
  parseVectorLiteral,
  toVectorLiteral,
} from "./vector";

const sample = (): number[] => Array.from({ length: EMBEDDING_DIMENSIONS }, (_, i) => i / 10);

describe("toVectorLiteral", () => {
  it("serialises exactly 1024 values as a pgvector literal", () => {
    const literal = toVectorLiteral(sample());
    expect(literal.startsWith("[0,0.1,0.2")).toBe(true);
    expect(literal.endsWith("]")).toBe(true);
  });

  it("rejects vectors of the wrong dimension", () => {
    expect(() => toVectorLiteral([1, 2, 3])).toThrow(RangeError);
  });
});

describe("parseVectorLiteral", () => {
  it("round-trips a serialised embedding", () => {
    const values = sample();
    expect(parseVectorLiteral(toVectorLiteral(values))).toEqual(values);
  });

  it("returns an empty array for an empty literal", () => {
    expect(parseVectorLiteral("[]")).toEqual([]);
  });
});
