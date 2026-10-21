import { describe, expect, it } from "vitest";
import { extractJsonReply } from "./extract.js";

describe("extractJsonReply", () => {
  it("returns the last fenced block that parses as JSON", () => {
    const reply = '```json\n{"a": 1}\n```\nand then\n```json\n{"b": 2}\n```';
    expect(extractJsonReply(reply)).toBe('{"b": 2}');
  });

  it("skips fenced blocks that are not valid JSON", () => {
    const reply = '```json\n{"a": 1}\n```\nnote:\n```ts\nconst x = 1\n```';
    expect(extractJsonReply(reply)).toBe('{"a": 1}');
  });

  it("returns the trimmed reply when there is no valid fenced block", () => {
    expect(extractJsonReply('  {"bare": true}  ')).toBe('{"bare": true}');
  });
});
