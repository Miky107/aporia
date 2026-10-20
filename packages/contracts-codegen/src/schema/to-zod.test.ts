import { describe, expect, it } from "vitest";
import { schemaToZod } from "./to-zod.js";
import { ContractError, type SchemaNode } from "./types.js";

const ctx = {
  resolveRef: (ref: string) => {
    if (ref === "#/named") return { name: "NamedSchema", schema: { type: "string" } };
    return { schema: { type: "integer" } as SchemaNode };
  },
};
const code = (node: SchemaNode): string => schemaToZod(node, ctx);

describe("schemaToZod", () => {
  it.each<[string, SchemaNode, string]>([
    ["string", { type: "string" }, "z.string()"],
    ["uuid", { type: "string", format: "uuid" }, "z.uuid()"],
    ["string constraints", { type: "string", maxLength: 3, pattern: "^a" }, 'z.string().max(3).regex(new RegExp("^a"))'],
    ["integer bounds", { type: "integer", minimum: 1, exclusiveMaximum: 9 }, "z.number().int().min(1).lt(9)"],
    ["boolean", { type: "boolean" }, "z.boolean()"],
    ["null only", { type: "null" }, "z.null()"],
    ["nullable", { type: ["string", "null"] }, "z.string().nullable()"],
    ["union", { type: ["integer", "string"] }, "z.union([z.number().int(), z.string()])"],
    ["const", { const: "1" }, 'z.literal("1")'],
    ["string enum", { enum: ["a", "b"] }, 'z.enum(["a","b"])'],
    ["mixed enum", { enum: [1, "b"] }, 'z.union([z.literal(1), z.literal("b")])'],
    ["any", {}, "z.unknown()"],
    ["array", { type: "array", items: { type: "boolean" }, minItems: 2 }, "z.array(z.boolean()).min(2)"],
    ["untyped array", { type: "array" }, "z.array(z.unknown())"],
    ["record", { type: "object", additionalProperties: { type: "number" } }, "z.record(z.string(), z.number())"],
    ["open object", { type: "object" }, "z.record(z.string(), z.unknown())"],
    ["description", { type: "string", description: "hi" }, 'z.string().describe("hi")'],
    ["named ref", { $ref: "#/named" }, "NamedSchema"],
    ["inlined ref", { $ref: "#/other" }, "z.number().int()"],
    ["oneOf", { oneOf: [{ type: "string" }, { type: "integer" }] }, "z.union([z.string(), z.number().int()])"],
    ["anyOf single", { anyOf: [{ type: "boolean" }] }, "z.boolean()"],
  ])("%s", (_name, node, expected) => {
    expect(code(node)).toBe(expected);
  });

  it("builds strict, loose and plain objects with required handling and sorted keys", () => {
    const props = { b: { type: "string" }, a: { type: "string" } };
    expect(code({ type: "object", properties: props, required: ["b"], additionalProperties: false })).toBe(
      'z.strictObject({\n  "a": z.string().optional(),\n  "b": z.string(),\n})',
    );
    expect(code({ properties: props, additionalProperties: true })).toContain("z.looseObject(");
    expect(code({ type: "object", properties: props, additionalProperties: { type: "number" } })).toContain(".catchall(z.number())");
    expect(code({ type: "object", required: ["x"] })).toContain('"x": z.unknown()');
  });

  it("merges object allOf and intersects otherwise", () => {
    const merged = code({
      allOf: [
        { type: "object", properties: { a: { type: "string" } }, required: ["a"], additionalProperties: false },
        { type: "object", properties: { b: { type: "string" } } },
      ],
    });
    expect(merged).toBe('z.object({\n  "a": z.string(),\n  "b": z.string().optional(),\n})');
    expect(code({ allOf: [{ type: "string" }, { type: "string", minLength: 1 }] })).toBe(
      "z.intersection(z.string(), z.string().min(1))",
    );
  });

  it("rejects unsupported types and runaway nesting", () => {
    expect(() => code({ type: "bigint" })).toThrow(ContractError);
    const loop = { resolveRef: () => ({ schema: { $ref: "#/loop" } as SchemaNode }) };
    expect(() => schemaToZod({ $ref: "#/loop" }, loop)).toThrow(/too deep/);
  });
});
