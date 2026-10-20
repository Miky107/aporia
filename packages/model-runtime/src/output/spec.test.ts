import { describe, expect, it } from "vitest";
import type { StructuredStrategy } from "../domain/request.js";
import { forcedToolName, jsonOutputSpec, schemaBlocks } from "./spec.js";

const schema = { type: "object", properties: { a: { type: "string" } } };

describe("output spec", () => {
  it("derives the forced tool name from the task id", () => {
    expect(forcedToolName("chat.reply.v2")).toBe("emit_chat_reply_v2");
  });

  it("names forced-tool specs with the emit_ prefix and others with the plain id", () => {
    expect(jsonOutputSpec("forced-tool", "a.b", schema)).toEqual({ kind: "json", strategy: "forced-tool", name: "emit_a_b", schema });
    expect(jsonOutputSpec("json-schema", "a.b", schema)).toEqual({ kind: "json", strategy: "json-schema", name: "a_b", schema });
  });

  it.each<StructuredStrategy>(["json-object", "prompted"])("%s embeds the schema in a cacheable system block", (strategy) => {
    const blocks = schemaBlocks(strategy, schema);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]?.cache).toBe(true);
    expect(blocks[0]?.text).toContain(JSON.stringify(schema));
  });

  it.each<StructuredStrategy>(["json-schema-strict", "json-schema", "forced-tool"])("%s adds no prompt block", (strategy) => {
    expect(schemaBlocks(strategy, schema)).toEqual([]);
  });

  it("is deterministic for identical input", () => {
    expect(schemaBlocks("prompted", schema)).toEqual(schemaBlocks("prompted", { ...schema }));
  });
});
