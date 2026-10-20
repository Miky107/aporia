import { describe, expect, it } from "vitest";
import { ContractError, asArray, asRecord, resolvePointer } from "./types.js";

describe("schema/types helpers", () => {
  it("asRecord and asArray accept the right shapes and reject others", () => {
    expect(asRecord({ a: 1 }, "x")).toEqual({ a: 1 });
    expect(() => asRecord([], "x")).toThrow(ContractError);
    expect(() => asRecord(null, "x")).toThrow(ContractError);
    expect(asArray([1], "x")).toEqual([1]);
    expect(() => asArray({}, "x")).toThrow(ContractError);
  });

  it("resolvePointer walks local pointers and fails on missing segments", () => {
    const doc = { $defs: { line: { type: "object" } } };
    expect(resolvePointer(doc, "#/$defs/line")).toEqual({ type: "object" });
    expect(() => resolvePointer(doc, "#/$defs/nope")).toThrow(/nope/);
  });
});
