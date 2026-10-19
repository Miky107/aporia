import { describe, expect, it } from "vitest";
import { compileSchema, schemaErrors } from "./json-schema";

const STRICT_SCHEMA = { type: "object", properties: { n: { type: "integer" } }, additionalProperties: false };

describe("schemaErrors", () => {
  it("returns no errors for valid data", () => {
    expect(schemaErrors(STRICT_SCHEMA, { n: 1 })).toEqual([]);
  });

  it("describes each error with its instance path", () => {
    const errors = schemaErrors(STRICT_SCHEMA, { n: "one", extra: true });
    expect(errors.some((error) => error.startsWith("/n "))).toBe(true);
    expect(errors.some((error) => error.includes("additional"))).toBe(true);
  });

  it("uses the root path for top-level errors", () => {
    expect(schemaErrors({ type: "object" }, 3)[0]).toMatch(/^\/ /);
  });

  it("accepts union types in strict mode", () => {
    expect(schemaErrors({ type: ["string", "null"] }, null)).toEqual([]);
  });

  it("rejects unknown keywords in strict mode but ignores them in lenient mode", () => {
    const schema = { type: "string", "j)": null };
    expect(() => compileSchema(schema)).toThrow(/unknown keyword/);
    expect(schemaErrors(schema, "x", "lenient")).toEqual([]);
  });
});

describe("compileSchema", () => {
  it("caches the compiled validator per schema object and mode", () => {
    const schema = { type: "number" };
    expect(compileSchema(schema)).toBe(compileSchema(schema));
    expect(compileSchema(schema, "lenient")).not.toBe(compileSchema(schema));
  });
});
