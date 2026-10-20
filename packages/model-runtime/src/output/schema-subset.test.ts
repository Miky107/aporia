import { describe, expect, it } from "vitest";
import { isStrictSchemaSubset } from "./schema-subset.js";

const strictObj = {
  type: "object",
  properties: { a: { type: "string" }, b: { type: "number" } },
  required: ["a", "b"],
  additionalProperties: false,
};

describe("isStrictSchemaSubset", () => {
  it("accepts undefined (no schema)", () => {
    expect(isStrictSchemaSubset(undefined)).toBe(true);
  });

  it("accepts a closed object with all properties required", () => {
    expect(isStrictSchemaSubset(strictObj)).toBe(true);
  });

  it.each([
    ["non-object schema", "string"],
    ["array as schema", []],
    ["null", null],
    ["free-form empty schema", {}],
    ["object without additionalProperties:false", { ...strictObj, additionalProperties: true }],
    ["object missing additionalProperties", { type: "object", properties: {}, required: [] }],
    ["optional property", { ...strictObj, required: ["a"] }],
    ["properties without type", { properties: { a: { type: "string" } }, required: ["a"] }],
  ])("rejects %s", (_name, schema) => {
    expect(isStrictSchemaSubset(schema)).toBe(false);
  });

  it("accepts an empty strict object", () => {
    expect(isStrictSchemaSubset({ type: "object", additionalProperties: false })).toBe(true);
  });

  it("recurses into properties, items, combinators and definitions", () => {
    const loose = { type: "object", properties: { x: {} }, required: ["x"], additionalProperties: false };
    expect(isStrictSchemaSubset({ ...strictObj, properties: { a: loose, b: { type: "number" } } })).toBe(false);
    expect(isStrictSchemaSubset({ type: "array", items: {} })).toBe(false);
    expect(isStrictSchemaSubset({ type: "array", items: strictObj })).toBe(true);
    expect(isStrictSchemaSubset({ anyOf: [strictObj, {}] })).toBe(false);
    expect(isStrictSchemaSubset({ anyOf: [strictObj, { type: "null" }] })).toBe(true);
    expect(isStrictSchemaSubset({ $ref: "#/$defs/x", $defs: { x: {} } })).toBe(false);
    expect(isStrictSchemaSubset({ $ref: "#/definitions/x", definitions: { x: strictObj } })).toBe(true);
  });

  it("accepts tuple-style items arrays", () => {
    expect(isStrictSchemaSubset({ type: "array", items: [{ type: "string" }, strictObj] })).toBe(true);
    expect(isStrictSchemaSubset({ type: "array", items: [{ type: "string" }, {}] })).toBe(false);
  });

  it("accepts enum and const leaves", () => {
    expect(isStrictSchemaSubset({ enum: ["a", "b"] })).toBe(true);
    expect(isStrictSchemaSubset({ const: 1 })).toBe(true);
  });

  it("stays fast on a deeply nested schema", () => {
    let schema: unknown = { type: "string" };
    for (let i = 0; i < 500; i++) schema = { type: "object", properties: { n: schema }, required: ["n"], additionalProperties: false };
    expect(isStrictSchemaSubset(schema)).toBe(true);
  });
});
