import { describe, expect, it } from "vitest";
import type { StructuredStrategy } from "../domain/request.js";
import { canonicalize } from "../registry/hash.js";
import { forcedToolName, jsonOutputSpec, schemaInstruction } from "./spec.js";

const schema = { type: "object", properties: { a: { type: "string" } } };

describe("output spec", () => {
  it("derives the forced tool name from the task id", () => {
    expect(forcedToolName("chat.reply.v2")).toBe("emit_chat_reply_v2");
  });

  it("names forced-tool specs with the emit_ prefix and others with the plain id", () => {
    expect(jsonOutputSpec("forced-tool", "a.b", schema)).toEqual({
      kind: "json",
      strategy: "forced-tool",
      name: "emit_a_b",
      schema,
    });
    expect(jsonOutputSpec("json-schema", "a.b", schema)).toEqual({
      kind: "json",
      strategy: "json-schema",
      name: "a_b",
      schema,
    });
  });

  it.each<StructuredStrategy>(["json-object", "prompted"])(
    "%s states the schema as instruction text",
    (strategy) => {
      expect(schemaInstruction(strategy, schema)).toContain(canonicalize(schema));
    },
  );

  it.each<StructuredStrategy>(["json-schema-strict", "json-schema", "forced-tool"])(
    "%s adds no instruction",
    (strategy) => {
      expect(schemaInstruction(strategy, schema)).toBeUndefined();
    },
  );

  it("serializes the schema with sorted keys, so key order cannot change the cached bytes", () => {
    const reordered = Object.fromEntries(Object.entries(schema).reverse()) as typeof schema;
    expect(schemaInstruction("prompted", reordered)).toBe(schemaInstruction("prompted", schema));
  });
});
