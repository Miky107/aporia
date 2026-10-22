import { describe, expect, it } from "vitest";
import { shapeOf } from "./prop-shape.js";

describe("shapeOf", () => {
  it("writes an array of objects as its item fields, required first and optional marked", () => {
    const nodes = {
      type: "array",
      items: { type: "object", required: ["id"], properties: { id: {}, label: {} } },
    };
    expect(shapeOf(nodes)).toBe("[{id, label?}]");
  });

  it("writes enums, unions, scalars and open objects", () => {
    expect(shapeOf({ type: "string", enum: ["a", "b"] })).toBe("a|b");
    expect(shapeOf({ type: ["number", "string"] })).toBe("number|string");
    expect(shapeOf({ type: "array", items: { type: "number" } })).toBe("[number]");
    expect(shapeOf({ type: "object", additionalProperties: true, properties: { _id: {} } })).toBe(
      "{_id?, …}",
    );
    expect(shapeOf({ oneOf: [{ type: "number" }, { type: "string" }] })).toBe("number | string");
    expect(shapeOf(undefined)).toBe("value");
  });

  it("nests one level of objects and arrays inside an item", () => {
    const schema = {
      type: "array",
      items: {
        type: "object",
        required: ["at"],
        properties: { at: { type: "array", items: { type: "number" } } },
      },
    };
    expect(shapeOf(schema)).toBe("[{at: [number]}]");
  });

  it("shows the length and size limits a composer hits", () => {
    const items = {
      type: "array",
      maxItems: 12,
      items: {
        type: "object",
        required: ["n", "label"],
        properties: {
          n: { type: "integer", maximum: 99 },
          label: { type: "string", maxLength: 40 },
          sub: { type: "string", maxLength: 90 },
          tags: { type: "array", items: { type: "string" }, maxItems: 3 },
        },
      },
    };
    expect(shapeOf(items)).toBe(
      "[{n, label: string ≤40, sub?: string ≤90, tags?: [string] ≤3}] ≤12",
    );
    expect(shapeOf({ type: "string", maxLength: 24 })).toBe("string ≤24");
    expect(shapeOf({ type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 })).toBe(
      "[number] ×2",
    );
  });
});
